package com.bugpassport.diagnostics

import com.bugpassport.crashanalysis.CrashEvidenceParser
import com.bugpassport.crashanalysis.CrashEvidenceRecord
import com.bugpassport.logcollector.LogPriority
import com.bugpassport.logcollector.LogcatCollector
import com.bugpassport.logcollector.ParsedLogEntry
import com.bugpassport.shizuku.ShizukuConnectionState
import com.bugpassport.shizuku.ShizukuManager
import com.bugpassport.storage.AnnotationEntity
import com.bugpassport.storage.BoundedLogEntity
import com.bugpassport.storage.CrashEvidenceEntity
import com.bugpassport.storage.InvestigationEntity
import com.bugpassport.storage.SessionStore
import com.bugpassport.storage.TimelineEventEntity
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.CopyOnWriteArraySet

interface ForegroundServiceController {
    fun startService(sessionId: String, title: String)
    fun stopService()
}

object NoOpForegroundServiceController : ForegroundServiceController {
    override fun startService(sessionId: String, title: String) {}
    override fun stopService() {}
}

class SessionManager(
    private val store: SessionStore,
    private val shizukuManager: ShizukuManager,
    private val collector: LogcatCollector,
    private val deviceInfoProvider: () -> JSONObject,
    private val foregroundController: ForegroundServiceController = NoOpForegroundServiceController
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val sessionMutex = Mutex()
    private val sessionListeners = CopyOnWriteArraySet<(JSONObject) -> Unit>()
    private val logBatchListeners = CopyOnWriteArraySet<(JSONArray) -> Unit>()

    @Volatile
    private var activeSessionId: String? = null

    @Volatile
    private var persistBoundedLogs: Boolean = true

    @Volatile
    private var lastShizukuState: ShizukuConnectionState = shizukuManager.getStatusSnapshot().connectionState

    init {
        collector.addBatchListener { batch ->
            val sid = activeSessionId ?: return@addBatchListener
            scope.launch { handleIncomingBatch(sid, batch) }
        }
        collector.addWarningListener { warning ->
            val sid = activeSessionId ?: return@addWarningListener
            scope.launch { appendSessionWarning(sid, warning) }
        }
        shizukuManager.addStatusListener { snapshot ->
            val prev = lastShizukuState
            lastShizukuState = snapshot.connectionState
            val sid = activeSessionId
            if (sid != null &&
                prev == ShizukuConnectionState.AUTHORIZED &&
                snapshot.connectionState != ShizukuConnectionState.AUTHORIZED
            ) {
                scope.launch {
                    handleShizukuDisconnectMidSession(sid, snapshot.connectionState)
                }
            }
        }
    }

    fun getActiveSessionIdSnapshot(): String? = activeSessionId

    private fun logLifecycle(msg: String) {
        runCatching { android.util.Log.i("BugPassport", msg) }
    }

    fun setPersistBoundedLogs(enabled: Boolean) {
        persistBoundedLogs = enabled
    }

    fun addSessionListener(listener: (JSONObject) -> Unit) {
        sessionListeners.add(listener)
    }

    fun removeSessionListener(listener: (JSONObject) -> Unit) {
        sessionListeners.remove(listener)
    }

    fun addLogBatchListener(listener: (JSONArray) -> Unit) {
        logBatchListeners.add(listener)
    }

    fun removeLogBatchListener(listener: (JSONArray) -> Unit) {
        logBatchListeners.remove(listener)
    }

    suspend fun startSession(inputJson: String): JSONObject = sessionMutex.withLock {
        // Stop any stale active session cleanly before starting a new one
        activeSessionId?.let { existing ->
            if (store.getSessionById(existing)?.status == "ACTIVE") {
                stopSessionLocked(existing)
            }
        }

        val input = JSONObject(inputJson)
        val now = System.currentTimeMillis()
        val sessionId = "INV-$now-${UUID.randomUUID().toString().take(4).uppercase()}"
        val title = input.optString("title", "").ifBlank { "Diagnostic Investigation" }
        val problemDescription = input.optString("problemDescription", "")
        val reproductionSteps = input.optString("reproductionSteps", "")
        val targetPackageName = if (input.isNull("targetPackageName")) null else input.optString("targetPackageName")
        val sourcesArr = input.optJSONArray("selectedSources") ?: JSONArray()
        val sources = (0 until sourcesArr.length()).map { sourcesArr.getString(it) }

        val shizukuStatus = shizukuManager.getStatusSnapshot()
        lastShizukuState = shizukuStatus.connectionState
        val warnings = mutableListOf<String>()
        val wantsSystemLogs = sources.contains("SYSTEM_LOGCAT") || sources.contains("CRASH_BUFFER")
        val canUseSystemLogs = shizukuStatus.connectionState == ShizukuConnectionState.AUTHORIZED

        if (wantsSystemLogs && !canUseSystemLogs) {
            warnings.add(
                "Shizuku was ${shizukuStatus.connectionState.name} at session start; falling back to own-app logs."
            )
        }

        val entity = InvestigationEntity(
            id = sessionId,
            title = title,
            problemDescription = problemDescription,
            reproductionSteps = reproductionSteps,
            targetPackageName = targetPackageName,
            status = "ACTIVE",
            startedAtMs = now,
            endedAtMs = null,
            selectedSourcesJson = JSONArray(sources).toString(),
            shizukuStateAtStart = shizukuStatus.connectionState.name,
            privilegeAtStart = shizukuStatus.privilegeLevel.name,
            deviceInfoJson = deviceInfoProvider().toString(),
            logCount = 0,
            errorCount = 0,
            crashCount = 0,
            annotationCount = 0,
            collectionWarningsJson = JSONArray(warnings).toString(),
            summary = "Investigation started and actively collecting bounded evidence."
        )

        store.upsertSession(entity)
        store.upsertTimelineEvent(
            TimelineEventEntity(
                id = "tl_start_$now",
                sessionId = sessionId,
                timestampMs = now,
                category = "SESSION_STARTED",
                title = "Investigation Started",
                description = "Sources: ${sources.joinToString(", ")}",
                severity = "INFO",
                evidenceRefId = null
            )
        )

        if (warnings.isNotEmpty()) {
            store.upsertTimelineEvent(
                TimelineEventEntity(
                    id = "tl_warn_${now + 1}",
                    sessionId = sessionId,
                    timestampMs = now + 1,
                    category = "SOURCE_UNAVAILABLE",
                    title = "Diagnostic Source Restricted",
                    description = warnings.first(),
                    severity = "WARNING",
                    evidenceRefId = null
                )
            )
        }

        if (!targetPackageName.isNullOrBlank()) {
            store.upsertTimelineEvent(
                TimelineEventEntity(
                    id = "tl_app_${now + 2}",
                    sessionId = sessionId,
                    timestampMs = now + 2,
                    category = "APP_SELECTED",
                    title = "Target App Selected",
                    description = targetPackageName,
                    severity = "INFO",
                    evidenceRefId = null
                )
            )
        }

        activeSessionId = sessionId
        collector.clear()
        logLifecycle("Started investigation $sessionId ($title) sources=${sources.joinToString(",")}")

        try {
            foregroundController.startService(sessionId, title)
        } catch (e: Exception) {
            appendSessionWarningLocked(sessionId, "Foreground service unavailable: ${e.message}")
        }

        if (sources.contains("OWN_LOGS") || wantsSystemLogs) {
            collector.start(useSystemBuffers = wantsSystemLogs && canUseSystemLogs)
        }

        val json = entityToJson(store.getSessionById(sessionId) ?: entity)
        sessionListeners.forEach { it(json) }
        json
    }

    suspend fun stopSession(sessionId: String): JSONObject = sessionMutex.withLock {
        stopSessionLocked(sessionId)
    }

    private suspend fun stopSessionLocked(sessionId: String): JSONObject {
        val current = store.getSessionById(sessionId)
            ?: throw IllegalArgumentException("Session $sessionId not found")

        collector.stop()
        foregroundController.stopService()
        if (activeSessionId == sessionId) {
            activeSessionId = null
        }

        val now = System.currentTimeMillis()
        val snapshotLogs = collector.snapshot()
        if (persistBoundedLogs && snapshotLogs.isNotEmpty()) {
            val entities = snapshotLogs.map { log ->
                BoundedLogEntity(
                    id = "${sessionId}_${log.id}",
                    sessionId = sessionId,
                    timestampMs = log.timestampMs,
                    formattedTime = log.formattedTime,
                    pid = log.pid,
                    tid = log.tid,
                    priority = log.priority.code,
                    tag = log.tag,
                    message = log.message,
                    buffer = log.buffer
                )
            }
            store.saveBoundedLogs(sessionId, entities)
        }
        collector.clear()
        logLifecycle("Stopped investigation $sessionId")

        val shizukuAuth = shizukuManager.getStatusSnapshot().connectionState == ShizukuConnectionState.AUTHORIZED
        val detectedCrashes = CrashEvidenceParser.analyze(sessionId, snapshotLogs, shizukuAuth)
        if (detectedCrashes.isNotEmpty()) {
            store.upsertCrashes(detectedCrashes.map { it.toEntity() })
        }

        val existingCrashes = store.getCrashesForSession(sessionId)
        val annotations = store.getAnnotationsForSession(sessionId)
        val errorTotal = maxOf(
            current.errorCount,
            snapshotLogs.count { it.priority == LogPriority.E || it.priority == LogPriority.F }
        )
        val logTotal = maxOf(current.logCount, snapshotLogs.size)

        val finalized = current.copy(
            status = "COMPLETED",
            endedAtMs = now,
            logCount = logTotal,
            errorCount = errorTotal,
            crashCount = existingCrashes.size,
            annotationCount = annotations.size,
            summary = "Captured $logTotal bounded log entries, $errorTotal error(s), and ${existingCrashes.size} crash record(s)."
        )
        store.upsertSession(finalized)
        store.upsertTimelineEvent(
            TimelineEventEntity(
                id = "tl_stop_$now",
                sessionId = sessionId,
                timestampMs = now,
                category = "SESSION_STOPPED",
                title = "Investigation Stopped",
                description = finalized.summary,
                severity = "INFO",
                evidenceRefId = null
            )
        )

        val json = entityToJson(finalized)
        sessionListeners.forEach { it(json) }
        return json
    }

    suspend fun recoverActiveSessionIfAny(): JSONObject? = sessionMutex.withLock {
        val active = store.getActiveSession() ?: return@withLock null
        activeSessionId = active.id
        runCatching { foregroundController.startService(active.id, active.title) }
        if (!collector.isRunning()) {
            val sourcesArr = JSONArray(active.selectedSourcesJson)
            val sources = (0 until sourcesArr.length()).map { sourcesArr.getString(it) }
            val wantsSystem = sources.contains("SYSTEM_LOGCAT") || sources.contains("CRASH_BUFFER")
            val shizukuReady = shizukuManager.getStatusSnapshot().connectionState == ShizukuConnectionState.AUTHORIZED
            collector.start(useSystemBuffers = wantsSystem && shizukuReady)
        }
        entityToJson(active)
    }

    private suspend fun handleIncomingBatch(sessionId: String, batch: List<ParsedLogEntry>) {
        if (batch.isEmpty()) return
        val updatedJson = sessionMutex.withLock {
            if (activeSessionId != sessionId) return@withLock null
            val session = store.getSessionById(sessionId) ?: return@withLock null
            if (session.status != "ACTIVE") return@withLock null

            if (persistBoundedLogs) {
                val entities = batch.map { log ->
                    BoundedLogEntity(
                        id = "${sessionId}_${log.id}",
                        sessionId = sessionId,
                        timestampMs = log.timestampMs,
                        formattedTime = log.formattedTime,
                        pid = log.pid,
                        tid = log.tid,
                        priority = log.priority.code,
                        tag = log.tag,
                        message = log.message,
                        buffer = log.buffer
                    )
                }
                store.saveBoundedLogs(sessionId, entities)
            }

            val errIncrement = batch.count { it.priority == LogPriority.E || it.priority == LogPriority.F }
            val shizukuAuth = shizukuManager.getStatusSnapshot().connectionState == ShizukuConnectionState.AUTHORIZED
            val newCrashes = CrashEvidenceParser.analyze(sessionId, batch, shizukuAuth)
            if (newCrashes.isNotEmpty()) {
                store.upsertCrashes(newCrashes.map { it.toEntity() })
                newCrashes.forEach { crash ->
                    store.upsertTimelineEvent(
                        TimelineEventEntity(
                            id = "tl_crash_${crash.id}",
                            sessionId = sessionId,
                            timestampMs = crash.timestampMs,
                            category = "CRASH_DETECTED",
                            title = "${crash.category.name}: ${crash.packageName ?: "Unknown"}",
                            description = crash.title,
                            severity = "CRITICAL",
                            evidenceRefId = crash.id
                        )
                    )
                }
            }

            val updated = session.copy(
                logCount = session.logCount + batch.size,
                errorCount = session.errorCount + errIncrement,
                crashCount = store.getCrashesForSession(sessionId).size
            )
            store.upsertSession(updated)
            entityToJson(updated)
        } ?: return

        batch.chunked(150).forEach { chunk ->
            val arr = JSONArray()
            chunk.forEach { arr.put(it.toJson()) }
            logBatchListeners.forEach { it(arr) }
        }
        sessionListeners.forEach { it(updatedJson) }
    }

    private suspend fun handleShizukuDisconnectMidSession(
        sessionId: String,
        newState: ShizukuConnectionState
    ) {
        val now = System.currentTimeMillis()
        sessionMutex.withLock {
            if (activeSessionId != sessionId) return@withLock
            appendSessionWarningLocked(
                sessionId,
                "Shizuku disconnected mid-session ($newState). Switched to own-app sandbox collection."
            )
            store.upsertTimelineEvent(
                TimelineEventEntity(
                    id = "tl_shiz_disc_$now",
                    sessionId = sessionId,
                    timestampMs = now,
                    category = "SHIZUKU_DISCONNECTED",
                    title = "Shizuku Disconnected",
                    description = "Privilege connection transitioned to $newState during investigation.",
                    severity = "WARNING",
                    evidenceRefId = null
                )
            )
        }
        if (collector.isRunning()) {
            collector.start(useSystemBuffers = false)
        }
    }

    private suspend fun appendSessionWarning(sessionId: String, warning: String) {
        sessionMutex.withLock {
            appendSessionWarningLocked(sessionId, warning)
        }
    }

    private suspend fun appendSessionWarningLocked(sessionId: String, warning: String) {
        val session = store.getSessionById(sessionId) ?: return
        val arr = JSONArray(session.collectionWarningsJson)
        val existing = (0 until arr.length()).map { arr.getString(it) }
        if (warning in existing) return
        arr.put(warning)
        val updated = session.copy(collectionWarningsJson = arr.toString())
        store.upsertSession(updated)
        sessionListeners.forEach { it(entityToJson(updated)) }
    }

    suspend fun getAllSessionsJson(): JSONArray {
        val arr = JSONArray()
        store.getAllSessions().forEach { arr.put(entityToJson(it)) }
        return arr
    }

    suspend fun getSessionByIdJson(sessionId: String): JSONObject? =
        store.getSessionById(sessionId)?.let { entityToJson(it) }

    suspend fun deleteInvestigation(sessionId: String) = sessionMutex.withLock {
        if (activeSessionId == sessionId) {
            collector.stop()
            collector.clear()
            foregroundController.stopService()
            activeSessionId = null
        }
        store.deleteInvestigationCascade(sessionId)
    }

    suspend fun deleteAllInvestigations() = sessionMutex.withLock {
        collector.stop()
        collector.clear()
        foregroundController.stopService()
        activeSessionId = null
        store.deleteAll()
    }

    suspend fun enforceRetentionDays(days: Int?): Int {
        if (days == null || days <= 0) return 0
        val cutoff = System.currentTimeMillis() - days * 86_400_000L
        return store.deleteSessionsOlderThan(cutoff)
    }

    suspend fun getLogsForSessionJson(sessionId: String?): JSONArray {
        val arr = JSONArray()
        val currentActive = activeSessionId
        if (sessionId == null) {
            if (currentActive == null) {
                return arr
            }
            val live = collector.snapshot()
            if (live.isNotEmpty()) {
                live.forEach { arr.put(it.toJson()) }
                return arr
            }
            return storedLogsToJsonArray(currentActive)
        }
        if (sessionId == currentActive) {
            val live = collector.snapshot()
            val stored = storedLogsToJsonArray(sessionId)
            if (live.isEmpty()) return stored
            if (stored.length() == 0) {
                live.forEach { arr.put(it.toJson()) }
                return arr
            }
            // Merge stored + live by id without duplicates (e.g. after process recovery)
            val seen = HashSet<String>(stored.length() + live.size)
            for (i in 0 until stored.length()) {
                val obj = stored.getJSONObject(i)
                val id = obj.optString("id")
                val strippedId = id.removePrefix("${sessionId}_")
                seen.add(strippedId)
                seen.add(id)
                arr.put(obj)
            }
            live.forEach { entry ->
                if (entry.id !in seen && "${sessionId}_${entry.id}" !in seen) {
                    arr.put(entry.toJson())
                }
            }
            return arr
        }
        return storedLogsToJsonArray(sessionId)
    }

    private suspend fun storedLogsToJsonArray(sessionId: String): JSONArray {
        val arr = JSONArray()
        store.getLogsForSession(sessionId).forEach { log ->
            arr.put(
                JSONObject().apply {
                    put("id", log.id)
                    put("timestampMs", log.timestampMs)
                    put("formattedTime", log.formattedTime)
                    put("pid", log.pid)
                    put("tid", log.tid)
                    put("priority", log.priority)
                    put("tag", log.tag)
                    put("message", log.message)
                    put("buffer", log.buffer)
                }
            )
        }
        return arr
    }

    suspend fun clearLogs(sessionId: String?) = sessionMutex.withLock {
        if (sessionId == null || sessionId == activeSessionId) {
            collector.clear()
        }
        store.clearLogs(sessionId)
    }

    suspend fun getCrashesForSessionJson(sessionId: String?): JSONArray {
        val arr = JSONArray()
        store.getCrashesForSession(sessionId).forEach { arr.put(crashEntityToJson(it)) }
        return arr
    }

    suspend fun updateCrashAttributionJson(crashId: String, packageName: String): JSONObject? {
        val updated = store.updateCrashPackage(crashId, packageName) ?: return null
        return crashEntityToJson(updated)
    }

    suspend fun getTimelineForSessionJson(sessionId: String): JSONArray {
        val records = store.getTimelineForSession(sessionId).map {
            val cat = runCatching { TimelineCategory.valueOf(it.category) }
                .getOrDefault(TimelineCategory.ERROR_DETECTED)
            val sev = runCatching { TimelineSeverity.valueOf(it.severity) }
                .getOrDefault(TimelineSeverity.INFO)
            TimelineEventRecord(
                id = it.id,
                sessionId = it.sessionId,
                timestampMs = it.timestampMs,
                category = cat,
                title = it.title,
                description = it.description,
                severity = sev,
                evidenceRefId = it.evidenceRefId
            )
        }
        val ordered = TimelineGenerator.orderChronologically(records)
        val arr = JSONArray()
        ordered.forEach { arr.put(it.toJson()) }
        return arr
    }

    suspend fun getAnnotationsForSessionJson(sessionId: String): JSONArray {
        val arr = JSONArray()
        store.getAnnotationsForSession(sessionId).forEach { arr.put(annotationEntityToJson(it)) }
        return arr
    }

    suspend fun saveAnnotationJson(
        sessionId: String,
        note: String,
        annotationId: String?,
        linkedEventId: String?,
        screenshotUri: String?,
        screenshotLabel: String?
    ): JSONObject = sessionMutex.withLock {
        val now = System.currentTimeMillis()
        val existing = if (annotationId != null) store.getAnnotationById(annotationId) else null
        val id = annotationId ?: "ann_$now"
        val entity = AnnotationEntity(
            id = id,
            sessionId = sessionId,
            timestampMs = existing?.timestampMs ?: now,
            updatedAtMs = now,
            note = note,
            linkedEventId = linkedEventId,
            screenshotUri = screenshotUri,
            screenshotLabel = screenshotLabel
        )
        store.upsertAnnotation(entity)

        if (existing == null) {
            store.upsertTimelineEvent(
                TimelineEventEntity(
                    id = "tl_ann_$now",
                    sessionId = sessionId,
                    timestampMs = now,
                    category = "ANNOTATION_ADDED",
                    title = "User Annotation Added",
                    description = note.take(120),
                    severity = "INFO",
                    evidenceRefId = id
                )
            )
            store.getSessionById(sessionId)?.let { sess ->
                val count = store.getAnnotationsForSession(sessionId).size
                store.upsertSession(sess.copy(annotationCount = count))
            }
        }
        annotationEntityToJson(entity)
    }

    suspend fun deleteAnnotation(annotationId: String) = sessionMutex.withLock {
        val existing = store.getAnnotationById(annotationId)
        store.deleteAnnotationById(annotationId)
        if (existing != null) {
            store.getSessionById(existing.sessionId)?.let { sess ->
                val count = store.getAnnotationsForSession(existing.sessionId).size
                store.upsertSession(sess.copy(annotationCount = count))
            }
        }
    }

    fun entityToJson(e: InvestigationEntity): JSONObject = JSONObject().apply {
        put("id", e.id)
        put("title", e.title)
        put("problemDescription", e.problemDescription)
        put("reproductionSteps", e.reproductionSteps)
        put("targetPackageName", e.targetPackageName ?: JSONObject.NULL)
        put("status", e.status)
        put("startedAtMs", e.startedAtMs)
        if (e.endedAtMs != null) put("endedAtMs", e.endedAtMs) else put("endedAtMs", JSONObject.NULL)
        put("selectedSources", JSONArray(e.selectedSourcesJson))
        put("shizukuStateAtStart", e.shizukuStateAtStart)
        put("privilegeAtStart", e.privilegeAtStart)
        put("logCount", e.logCount)
        put("errorCount", e.errorCount)
        put("crashCount", e.crashCount)
        put("annotationCount", e.annotationCount)
        put("collectionWarnings", JSONArray(e.collectionWarningsJson))
        put("summary", e.summary)
    }

    private fun CrashEvidenceRecord.toEntity() = CrashEvidenceEntity(
        id = id,
        sessionId = sessionId,
        packageName = packageName,
        processName = processName,
        timestampMs = timestampMs,
        category = category.name,
        title = title,
        stackTrace = stackTrace,
        contextLogsJson = JSONArray(contextLogs).toString(),
        confidence = confidence.name,
        confidenceReason = confidenceReason,
        missingInformationJson = JSONArray(missingInformation).toString()
    )

    fun crashEntityToJson(e: CrashEvidenceEntity): JSONObject = JSONObject().apply {
        put("id", e.id)
        put("sessionId", e.sessionId)
        put("packageName", e.packageName ?: JSONObject.NULL)
        put("processName", e.processName ?: JSONObject.NULL)
        put("timestampMs", e.timestampMs)
        put("category", e.category)
        put("title", e.title)
        put("stackTrace", e.stackTrace)
        put("contextLogs", JSONArray(e.contextLogsJson))
        put("confidence", e.confidence)
        put("confidenceReason", e.confidenceReason)
        put("missingInformation", JSONArray(e.missingInformationJson))
    }

    private fun annotationEntityToJson(e: AnnotationEntity): JSONObject = JSONObject().apply {
        put("id", e.id)
        put("sessionId", e.sessionId)
        put("timestampMs", e.timestampMs)
        put("updatedAtMs", e.updatedAtMs)
        put("note", e.note)
        put("linkedEventId", e.linkedEventId ?: JSONObject.NULL)
        put("screenshotUri", e.screenshotUri ?: JSONObject.NULL)
        put("screenshotLabel", e.screenshotLabel ?: JSONObject.NULL)
    }
}
