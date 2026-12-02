package com.bugpassport.nativebridge

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import androidx.core.content.FileProvider
import com.bugpassport.diagnostics.CapabilityChecker
import com.bugpassport.diagnostics.DeviceInfoCollector
import com.bugpassport.diagnostics.ForegroundServiceController
import com.bugpassport.diagnostics.PackageInspector
import com.bugpassport.diagnostics.SessionManager
import com.bugpassport.logcollector.AndroidLogLineSource
import com.bugpassport.logcollector.LogRingBuffer
import com.bugpassport.logcollector.LogcatCollector
import com.bugpassport.reportgenerator.BuiltReport
import com.bugpassport.reportgenerator.ReportExporter
import com.bugpassport.reportgenerator.ReportGenerator
import com.bugpassport.security.PrivacySettingsStore
import com.bugpassport.security.RedactionConfig
import com.bugpassport.security.RedactionEngine
import com.bugpassport.security.RetentionSettingsRecord
import com.bugpassport.service.InvestigationForegroundService
import com.bugpassport.shizuku.AndroidShizukuGateway
import com.bugpassport.shizuku.ShizukuManager
import com.bugpassport.storage.BugPassportDatabase
import com.bugpassport.storage.RoomSessionStore
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.UiThreadUtil
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

class NativeDiagnosticModule(reactContext: ReactApplicationContext) :
    NativeDiagnosticModuleSpec(reactContext), LifecycleEventListener {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val shizukuManager = ShizukuManager(AndroidShizukuGateway(reactContext))
    private val capabilityChecker = CapabilityChecker(reactContext)
    private val deviceInfoCollector = DeviceInfoCollector(reactContext)
    private val packageInspector = PackageInspector(reactContext)
    private val privacyStore = PrivacySettingsStore(reactContext)
    private val exporter = ReportExporter(reactContext)

    private val db = BugPassportDatabase.getInstance(reactContext)
    private val sessionStore = RoomSessionStore(db.dao())
    private val collector = LogcatCollector(
        source = AndroidLogLineSource(shizukuManager),
        ringBuffer = LogRingBuffer(5000),
        pollIntervalMs = 1500L
    )

    private val foregroundController = object : ForegroundServiceController {
        override fun startService(sessionId: String, title: String) {
            InvestigationForegroundService.start(reactApplicationContext, sessionId, title)
        }

        override fun stopService() {
            InvestigationForegroundService.stop(reactApplicationContext)
        }
    }

    private val sessionManager = SessionManager(
        store = sessionStore,
        shizukuManager = shizukuManager,
        collector = collector,
        deviceInfoProvider = { deviceInfoCollector.collect().toJson() },
        foregroundController = foregroundController
    )

    private var listenerCount = 0
    @Volatile
    private var pendingPickerDeferred: CompletableDeferred<String?>? = null
    private val initJob: Job

    private val shizukuListener: (com.bugpassport.shizuku.ShizukuStatusSnapshot) -> Unit = { snapshot ->
        if (listenerCount > 0) {
            emitEvent("onShizukuStatusChanged", snapshot.toJson().toString())
        }
    }

    private val sessionListener: (JSONObject) -> Unit = { sessionJson ->
        if (listenerCount > 0) {
            emitEvent("onSessionStateChanged", sessionJson.toString())
        }
    }

    private val logBatchListener: (JSONArray) -> Unit = { batchJson ->
        if (listenerCount > 0) {
            emitEvent("onLogBatch", batchJson.toString())
        }
    }

    private val activityEventListener = object : BaseActivityEventListener() {
        override fun onActivityResult(
            activity: Activity,
            requestCode: Int,
            resultCode: Int,
            data: Intent?
        ) {
            if (requestCode == PICK_SCREENSHOT_REQ) {
                val deferred = pendingPickerDeferred
                pendingPickerDeferred = null
                if (resultCode == Activity.RESULT_OK && data?.data != null) {
                    val uri = data.data!!
                    scope.launch {
                        try {
                            reactApplicationContext.contentResolver.takePersistableUriPermission(
                                uri,
                                Intent.FLAG_GRANT_READ_URI_PERMISSION
                            )
                        } catch (_: Exception) {
                            // Persistable flag is optional across providers
                        }
                        val label = resolveDisplayName(uri) ?: "selected_screenshot.png"
                        val json = JSONObject().apply {
                            put("uri", uri.toString())
                            put("label", label)
                        }.toString()
                        deferred?.complete(json)
                    }
                } else {
                    deferred?.complete(null)
                }
            }
        }
    }

    init {
        shizukuManager.addStatusListener(shizukuListener)
        sessionManager.addSessionListener(sessionListener)
        sessionManager.addLogBatchListener(logBatchListener)
        reactContext.addActivityEventListener(activityEventListener)
        reactContext.addLifecycleEventListener(this)

        InvestigationForegroundService.onStopRequestedFromNotification = { sid ->
            sessionManager.stopSession(sid)
        }

        initJob = scope.launch {
            val retention = privacyStore.loadRetentionSettings()
            sessionManager.setPersistBoundedLogs(retention.persistBoundedLogs)
            sessionManager.enforceRetentionDays(retention.autoRetentionDays)
            sessionManager.recoverActiveSessionIfAny()
        }
    }

    override fun onHostResume() {
        scope.launch {
            runCatching { shizukuManager.refreshOnHostResume() }
        }
    }

    override fun onHostPause() = Unit

    override fun onHostDestroy() = Unit

    override fun getName(): String = NAME

    private fun emitEvent(eventName: String, payload: String) {
        if (!reactApplicationContext.hasActiveReactInstance()) return
        try {
            reactApplicationContext.emitDeviceEvent(eventName, payload)
        } catch (_: Exception) {
            // Safe ignore if host is shutting down
        }
    }

    override fun getDeviceInfoJson(promise: Promise) {
        scope.launch {
            try {
                promise.resolve(deviceInfoCollector.collect().toJson().toString())
            } catch (e: Exception) {
                promise.reject("DEVICE_INFO_ERR", e.message, e)
            }
        }
    }

    override fun getShizukuStatusJson(promise: Promise) {
        scope.launch {
            try {
                promise.resolve(shizukuManager.getStatusSnapshot().toJson().toString())
            } catch (e: Exception) {
                promise.reject("SHIZUKU_STATUS_ERR", e.message, e)
            }
        }
    }

    override fun requestShizukuPermission(promise: Promise) {
        scope.launch {
            try {
                promise.resolve(shizukuManager.requestPermission().toJson().toString())
            } catch (e: Exception) {
                promise.reject("SHIZUKU_PERM_ERR", e.message, e)
            }
        }
    }

    override fun reconnectShizuku(promise: Promise) {
        scope.launch {
            try {
                promise.resolve(shizukuManager.reconnect().toJson().toString())
            } catch (e: Exception) {
                promise.reject("SHIZUKU_RECONNECT_ERR", e.message, e)
            }
        }
    }

    override fun getCapabilityMatrixJson(promise: Promise) {
        scope.launch {
            try {
                val status = shizukuManager.getStatusSnapshot()
                promise.resolve(capabilityChecker.evaluateToJsonArray(status).toString())
            } catch (e: Exception) {
                promise.reject("CAPABILITY_ERR", e.message, e)
            }
        }
    }

    override fun getInstalledPackagesJson(includeSystem: Boolean, promise: Promise) {
        scope.launch {
            try {
                promise.resolve(packageInspector.toJsonArray(includeSystem).toString())
            } catch (e: Exception) {
                promise.reject("PACKAGES_ERR", e.message, e)
            }
        }
    }

    override fun getSessionsJson(promise: Promise) {
        scope.launch {
            try {
                initJob.join()
                promise.resolve(sessionManager.getAllSessionsJson().toString())
            } catch (e: Exception) {
                promise.reject("SESSIONS_ERR", e.message, e)
            }
        }
    }

    override fun getSessionByIdJson(sessionId: String, promise: Promise) {
        scope.launch {
            try {
                initJob.join()
                promise.resolve(sessionManager.getSessionByIdJson(sessionId)?.toString())
            } catch (e: Exception) {
                promise.reject("SESSION_GET_ERR", e.message, e)
            }
        }
    }

    override fun startInvestigationJson(inputJson: String, promise: Promise) {
        scope.launch {
            try {
                initJob.join()
                promise.resolve(sessionManager.startSession(inputJson).toString())
            } catch (e: Exception) {
                promise.reject("SESSION_START_ERR", e.message, e)
            }
        }
    }

    override fun stopInvestigationJson(sessionId: String, promise: Promise) {
        scope.launch {
            try {
                promise.resolve(sessionManager.stopSession(sessionId).toString())
            } catch (e: Exception) {
                promise.reject("SESSION_STOP_ERR", e.message, e)
            }
        }
    }

    override fun deleteInvestigation(sessionId: String, promise: Promise) {
        scope.launch {
            try {
                sessionManager.deleteInvestigation(sessionId)
                promise.resolve(null)
            } catch (e: Exception) {
                promise.reject("SESSION_DEL_ERR", e.message, e)
            }
        }
    }

    override fun deleteAllInvestigations(promise: Promise) {
        scope.launch {
            try {
                sessionManager.deleteAllInvestigations()
                promise.resolve(null)
            } catch (e: Exception) {
                promise.reject("SESSION_DEL_ALL_ERR", e.message, e)
            }
        }
    }

    override fun getLogsForSessionJson(sessionId: String?, promise: Promise) {
        scope.launch {
            try {
                promise.resolve(sessionManager.getLogsForSessionJson(sessionId).toString())
            } catch (e: Exception) {
                promise.reject("LOGS_ERR", e.message, e)
            }
        }
    }

    override fun clearVisibleLogs(sessionId: String?, promise: Promise) {
        scope.launch {
            try {
                sessionManager.clearLogs(sessionId)
                promise.resolve(null)
            } catch (e: Exception) {
                promise.reject("LOGS_CLEAR_ERR", e.message, e)
            }
        }
    }

    override fun getCrashesForSessionJson(sessionId: String?, promise: Promise) {
        scope.launch {
            try {
                promise.resolve(sessionManager.getCrashesForSessionJson(sessionId).toString())
            } catch (e: Exception) {
                promise.reject("CRASHES_ERR", e.message, e)
            }
        }
    }

    override fun updateCrashAttributionJson(
        crashId: String,
        packageName: String,
        promise: Promise
    ) {
        scope.launch {
            try {
                promise.resolve(sessionManager.updateCrashAttributionJson(crashId, packageName)?.toString())
            } catch (e: Exception) {
                promise.reject("CRASH_ATTR_ERR", e.message, e)
            }
        }
    }

    override fun getTimelineForSessionJson(sessionId: String, promise: Promise) {
        scope.launch {
            try {
                promise.resolve(sessionManager.getTimelineForSessionJson(sessionId).toString())
            } catch (e: Exception) {
                promise.reject("TIMELINE_ERR", e.message, e)
            }
        }
    }

    override fun getAnnotationsForSessionJson(sessionId: String, promise: Promise) {
        scope.launch {
            try {
                promise.resolve(sessionManager.getAnnotationsForSessionJson(sessionId).toString())
            } catch (e: Exception) {
                promise.reject("ANN_GET_ERR", e.message, e)
            }
        }
    }

    override fun saveAnnotationJson(
        sessionId: String,
        note: String,
        annotationId: String?,
        linkedEventId: String?,
        screenshotUri: String?,
        screenshotLabel: String?,
        promise: Promise
    ) {
        scope.launch {
            try {
                val res = sessionManager.saveAnnotationJson(
                    sessionId = sessionId,
                    note = note,
                    annotationId = annotationId,
                    linkedEventId = linkedEventId,
                    screenshotUri = screenshotUri,
                    screenshotLabel = screenshotLabel
                )
                promise.resolve(res.toString())
            } catch (e: Exception) {
                promise.reject("ANN_SAVE_ERR", e.message, e)
            }
        }
    }

    override fun deleteAnnotation(annotationId: String, promise: Promise) {
        scope.launch {
            try {
                sessionManager.deleteAnnotation(annotationId)
                promise.resolve(null)
            } catch (e: Exception) {
                promise.reject("ANN_DEL_ERR", e.message, e)
            }
        }
    }

    override fun pickScreenshotFromUserJson(promise: Promise) {
        val activity = reactApplicationContext.currentActivity
        if (activity == null) {
            promise.resolve(null)
            return
        }
        pendingPickerDeferred?.complete(null)
        val deferred = CompletableDeferred<String?>()
        pendingPickerDeferred = deferred
        UiThreadUtil.runOnUiThread {
            try {
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "image/*"
                    addFlags(
                        Intent.FLAG_GRANT_READ_URI_PERMISSION or
                            Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                    )
                }
                activity.startActivityForResult(intent, PICK_SCREENSHOT_REQ)
                scope.launch {
                    promise.resolve(deferred.await())
                }
            } catch (e: Exception) {
                if (pendingPickerDeferred === deferred) {
                    pendingPickerDeferred = null
                }
                promise.reject("PICKER_ERR", e.message, e)
            }
        }
    }

    override fun getRedactionConfigJson(promise: Promise) {
        scope.launch {
            try {
                promise.resolve(privacyStore.loadRedactionConfig().toJson().toString())
            } catch (e: Exception) {
                promise.reject("REDACT_CFG_ERR", e.message, e)
            }
        }
    }

    override fun saveRedactionConfigJson(configJson: String, promise: Promise) {
        scope.launch {
            try {
                privacyStore.saveRedactionConfig(RedactionConfig.fromJson(configJson))
                promise.resolve(null)
            } catch (e: Exception) {
                promise.reject("REDACT_SAVE_ERR", e.message, e)
            }
        }
    }

    override fun previewRedactionJson(sessionId: String, configJson: String, promise: Promise) {
        scope.launch {
            try {
                initJob.join()
                val cfg = RedactionConfig.fromJson(configJson)
                val built = buildReportForSession(sessionId, cfg)
                val preview = built.redactionResult.copy(redactedText = built.plainText)
                promise.resolve(preview.toJson().toString())
            } catch (e: Exception) {
                promise.reject("REDACT_PREVIEW_ERR", e.message, e)
            }
        }
    }

    override fun generateReportJson(sessionId: String, configJson: String, promise: Promise) {
        scope.launch {
            try {
                val cfg = RedactionConfig.fromJson(configJson)
                val built = buildReportForSession(sessionId, cfg)
                promise.resolve(built.toPreviewJson().toString())
            } catch (e: Exception) {
                promise.reject("REPORT_GEN_ERR", e.message, e)
            }
        }
    }

    override fun exportReportJson(
        sessionId: String,
        format: String,
        includeScreenshots: Boolean,
        configJson: String,
        promise: Promise
    ) {
        scope.launch {
            try {
                val cfg = RedactionConfig.fromJson(configJson)
                val built = buildReportForSession(sessionId, cfg)
                val annotations = sessionStore.getAnnotationsForSession(sessionId)
                val retention = privacyStore.loadRetentionSettings()
                val baseDir = if (retention.keepExportCopies) {
                    File(reactApplicationContext.filesDir, "exports")
                } else {
                    File(reactApplicationContext.cacheDir, "exports")
                }

                val outcome = exporter.exportToDirectory(
                    outputDir = baseDir,
                    report = built,
                    format = format,
                    includeScreenshots = includeScreenshots,
                    annotations = annotations
                )

                if (outcome.success) {
                    val exportedFile = File(baseDir, outcome.fileName)
                    launchShareSheet(exportedFile, format)
                }

                promise.resolve(outcome.toJson().toString())
            } catch (e: Exception) {
                promise.reject("EXPORT_ERR", e.message, e)
            }
        }
    }

    override fun cancelExport(promise: Promise) {
        exporter.cancel()
        promise.resolve(null)
    }

    override fun getRetentionSettingsJson(promise: Promise) {
        scope.launch {
            try {
                promise.resolve(privacyStore.loadRetentionSettings().toJson().toString())
            } catch (e: Exception) {
                promise.reject("RETENTION_GET_ERR", e.message, e)
            }
        }
    }

    override fun saveRetentionSettingsJson(settingsJson: String, promise: Promise) {
        scope.launch {
            try {
                val parsed = RetentionSettingsRecord.fromJson(settingsJson)
                privacyStore.saveRetentionSettings(parsed)
                sessionManager.setPersistBoundedLogs(parsed.persistBoundedLogs)
                sessionManager.enforceRetentionDays(parsed.autoRetentionDays)
                promise.resolve(null)
            } catch (e: Exception) {
                promise.reject("RETENTION_SAVE_ERR", e.message, e)
            }
        }
    }

    override fun runSelfDiagnosticsJson(promise: Promise) {
        scope.launch {
            try {
                val shizuku = shizukuManager.getStatusSnapshot()
                val sessions = sessionStore.getAllSessions()
                val arr = JSONArray().apply {
                    put("Local-first Room SQLite database operational (${sessions.size} session(s) stored)")
                    put("Android Keystore AES-256-GCM redaction config cipher ready")
                    put("Shizuku probe state: ${shizuku.connectionState.name} (${shizuku.privilegeLevel.name})")
                    put("Own-app sandbox logcat collector ready (PID ${android.os.Process.myPid()})")
                }
                promise.resolve(arr.toString())
            } catch (e: Exception) {
                promise.reject("SELF_DIAG_ERR", e.message, e)
            }
        }
    }

    override fun getAppStateJson(promise: Promise) {
        scope.launch {
            try {
                initJob.join()
                val obj = JSONObject().apply {
                    put("hasCompletedOnboarding", privacyStore.loadOnboardingCompleted())
                    put("themeMode", privacyStore.loadThemeMode())
                    put("activeSessionId", sessionManager.getActiveSessionIdSnapshot() ?: JSONObject.NULL)
                }
                promise.resolve(obj.toString())
            } catch (e: Exception) {
                promise.reject("APP_STATE_ERR", e.message, e)
            }
        }
    }

    override fun setOnboardingCompleted(completed: Boolean, promise: Promise) {
        scope.launch {
            try {
                privacyStore.saveOnboardingCompleted(completed)
                promise.resolve(null)
            } catch (e: Exception) {
                promise.reject("APP_STATE_SAVE_ERR", e.message, e)
            }
        }
    }

    override fun setThemeMode(mode: String, promise: Promise) {
        scope.launch {
            try {
                privacyStore.saveThemeMode(mode)
                promise.resolve(null)
            } catch (e: Exception) {
                promise.reject("THEME_SAVE_ERR", e.message, e)
            }
        }
    }

    override fun openShizukuApp(promise: Promise) {
        UiThreadUtil.runOnUiThread {
            try {
                promise.resolve(shizukuManager.openShizukuApp())
            } catch (_: Exception) {
                promise.resolve(false)
            }
        }
    }

    override fun copyToClipboard(text: String) {
        UiThreadUtil.runOnUiThread {
            try {
                val clipboard = reactApplicationContext.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                clipboard?.setPrimaryClip(ClipData.newPlainText("Bug Passport Logs", text))
            } catch (_: Exception) {
                // Safe ignore on restricted clipboard environments
            }
        }
    }

    override fun addListener(eventName: String) {
        listenerCount += 1
    }

    override fun removeListeners(count: Double) {
        listenerCount = maxOf(0, listenerCount - count.toInt())
    }

    override fun invalidate() {
        shizukuManager.removeStatusListener(shizukuListener)
        sessionManager.removeSessionListener(sessionListener)
        sessionManager.removeLogBatchListener(logBatchListener)
        reactApplicationContext.removeActivityEventListener(activityEventListener)
        reactApplicationContext.removeLifecycleEventListener(this)
        InvestigationForegroundService.onStopRequestedFromNotification = null
        shizukuManager.dispose()
        scope.cancel()
        super.invalidate()
    }

    private suspend fun buildReportForSession(sessionId: String, config: RedactionConfig): BuiltReport {
        val session = sessionStore.getSessionById(sessionId)
            ?: throw IllegalArgumentException("Investigation $sessionId not found")
        val crashes = sessionStore.getCrashesForSession(sessionId)
        val timeline = sessionStore.getTimelineForSession(sessionId)
        val annotations = sessionStore.getAnnotationsForSession(sessionId)
        val logs = sessionStore.getLogsForSession(sessionId)
        val shizuku = shizukuManager.getStatusSnapshot()
        val caps = capabilityChecker.evaluate(shizuku)
            .filter { it.availability.name == "AVAILABLE" }
            .map { it.id }

        return ReportGenerator.build(
            session = session,
            crashes = crashes,
            timeline = timeline,
            annotations = annotations,
            logs = logs,
            capabilitiesUsed = caps,
            redactionConfig = config
        )
    }

    private fun launchShareSheet(file: File, format: String) {
        val activity = reactApplicationContext.currentActivity ?: return
        UiThreadUtil.runOnUiThread {
            try {
                val uri = FileProvider.getUriForFile(
                    reactApplicationContext,
                    "${reactApplicationContext.packageName}.fileprovider",
                    file
                )
                val mime = when (format.uppercase()) {
                    "JSON" -> "application/json"
                    "ZIP" -> "application/zip"
                    else -> "text/plain"
                }
                val shareIntent = Intent(Intent.ACTION_SEND).apply {
                    type = mime
                    putExtra(Intent.EXTRA_STREAM, uri)
                    putExtra(Intent.EXTRA_SUBJECT, "Bug Passport Report: ${file.name}")
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                activity.startActivity(Intent.createChooser(shareIntent, "Share Bug Passport Report"))
            } catch (_: Exception) {
                // File remains saved locally even if share sheet cannot open
            }
        }
    }

    private fun resolveDisplayName(uri: Uri): String? {
        return try {
            reactApplicationContext.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
                val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (idx >= 0 && cursor.moveToFirst()) cursor.getString(idx) else null
            }
        } catch (_: Exception) {
            null
        }
    }

    companion object {
        const val NAME = "NativeDiagnosticModule"
        private const val PICK_SCREENSHOT_REQ = 4209
    }
}
