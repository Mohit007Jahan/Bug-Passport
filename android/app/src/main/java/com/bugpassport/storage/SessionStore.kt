package com.bugpassport.storage

/**
 * Storage contract decoupled from Room concrete class for fast JVM unit testing.
 */
interface SessionStore {
    suspend fun upsertSession(session: InvestigationEntity)
    suspend fun getAllSessions(): List<InvestigationEntity>
    suspend fun getSessionById(sessionId: String): InvestigationEntity?
    suspend fun getActiveSession(): InvestigationEntity?
    suspend fun deleteInvestigationCascade(sessionId: String)
    suspend fun deleteSessionsOlderThan(cutoffMs: Long): Int
    suspend fun deleteAll()

    suspend fun upsertTimelineEvent(event: TimelineEventEntity)
    suspend fun getTimelineForSession(sessionId: String): List<TimelineEventEntity>

    suspend fun upsertCrashes(crashes: List<CrashEvidenceEntity>)
    suspend fun getCrashesForSession(sessionId: String?): List<CrashEvidenceEntity>
    suspend fun updateCrashPackage(crashId: String, packageName: String): CrashEvidenceEntity?

    suspend fun upsertAnnotation(annotation: AnnotationEntity)
    suspend fun getAnnotationsForSession(sessionId: String): List<AnnotationEntity>
    suspend fun getAnnotationById(annotationId: String): AnnotationEntity?
    suspend fun deleteAnnotationById(annotationId: String)

    suspend fun saveBoundedLogs(sessionId: String, logs: List<BoundedLogEntity>)
    suspend fun getLogsForSession(sessionId: String, limit: Int = 2000): List<BoundedLogEntity>
    suspend fun clearLogs(sessionId: String?)
}

class RoomSessionStore(private val dao: BugPassportDao) : SessionStore {
    override suspend fun upsertSession(session: InvestigationEntity) = dao.upsertSession(session)
    override suspend fun getAllSessions(): List<InvestigationEntity> = dao.getAllSessions()
    override suspend fun getSessionById(sessionId: String): InvestigationEntity? = dao.getSessionById(sessionId)
    override suspend fun getActiveSession(): InvestigationEntity? = dao.getActiveSession()

    override suspend fun deleteInvestigationCascade(sessionId: String) {
        dao.deleteTimelineForSession(sessionId)
        dao.deleteCrashesForSession(sessionId)
        dao.deleteAnnotationsForSession(sessionId)
        dao.deleteLogsForSession(sessionId)
        dao.deleteSessionById(sessionId)
    }

    override suspend fun deleteSessionsOlderThan(cutoffMs: Long): Int =
        dao.deleteSessionsOlderThan(cutoffMs)

    override suspend fun deleteAll() {
        dao.deleteAllTimelineEvents()
        dao.deleteAllCrashes()
        dao.deleteAllAnnotations()
        dao.deleteAllLogs()
        dao.deleteAllSessions()
    }

    override suspend fun upsertTimelineEvent(event: TimelineEventEntity) = dao.upsertTimelineEvent(event)
    override suspend fun getTimelineForSession(sessionId: String): List<TimelineEventEntity> =
        dao.getTimelineForSession(sessionId)

    override suspend fun upsertCrashes(crashes: List<CrashEvidenceEntity>) = dao.upsertCrashes(crashes)
    override suspend fun getCrashesForSession(sessionId: String?): List<CrashEvidenceEntity> =
        if (sessionId != null) dao.getCrashesForSession(sessionId) else dao.getAllCrashes()

    override suspend fun updateCrashPackage(crashId: String, packageName: String): CrashEvidenceEntity? {
        dao.updateCrashPackage(crashId, packageName)
        return dao.getCrashById(crashId)
    }

    override suspend fun upsertAnnotation(annotation: AnnotationEntity) = dao.upsertAnnotation(annotation)
    override suspend fun getAnnotationsForSession(sessionId: String): List<AnnotationEntity> =
        dao.getAnnotationsForSession(sessionId)
    override suspend fun getAnnotationById(annotationId: String): AnnotationEntity? =
        dao.getAnnotationById(annotationId)

    override suspend fun deleteAnnotationById(annotationId: String) = dao.deleteAnnotationById(annotationId)

    override suspend fun saveBoundedLogs(sessionId: String, logs: List<BoundedLogEntity>) {
        if (logs.isNotEmpty()) {
            dao.insertLogs(logs.takeLast(2000))
            dao.pruneLogsForSession(sessionId, 2000)
        }
    }

    override suspend fun getLogsForSession(sessionId: String, limit: Int): List<BoundedLogEntity> =
        dao.getLogsForSession(sessionId, limit)

    override suspend fun clearLogs(sessionId: String?) {
        if (sessionId != null) dao.deleteLogsForSession(sessionId) else dao.deleteAllLogs()
    }
}

class InMemorySessionStore : SessionStore {
    private val lock = Any()
    private val sessions = LinkedHashMap<String, InvestigationEntity>()
    private val timeline = LinkedHashMap<String, TimelineEventEntity>()
    private val crashes = LinkedHashMap<String, CrashEvidenceEntity>()
    private val annotations = LinkedHashMap<String, AnnotationEntity>()
    private val logs = LinkedHashMap<String, BoundedLogEntity>()

    override suspend fun upsertSession(session: InvestigationEntity) = synchronized(lock) {
        sessions[session.id] = session
    }

    override suspend fun getAllSessions(): List<InvestigationEntity> = synchronized(lock) {
        sessions.values.sortedByDescending { it.startedAtMs }
    }

    override suspend fun getSessionById(sessionId: String): InvestigationEntity? = synchronized(lock) {
        sessions[sessionId]
    }

    override suspend fun getActiveSession(): InvestigationEntity? = synchronized(lock) {
        sessions.values.filter { it.status == "ACTIVE" }.maxByOrNull { it.startedAtMs }
    }

    override suspend fun deleteInvestigationCascade(sessionId: String) = synchronized(lock) {
        sessions.remove(sessionId)
        timeline.entries.removeIf { it.value.sessionId == sessionId }
        crashes.entries.removeIf { it.value.sessionId == sessionId }
        annotations.entries.removeIf { it.value.sessionId == sessionId }
        logs.entries.removeIf { it.value.sessionId == sessionId }
        Unit
    }

    override suspend fun deleteSessionsOlderThan(cutoffMs: Long): Int = synchronized(lock) {
        val expiredIds = sessions.values
            .filter { it.startedAtMs < cutoffMs && it.status != "ACTIVE" }
            .map { it.id }
        expiredIds.forEach { sid ->
            sessions.remove(sid)
            timeline.entries.removeIf { it.value.sessionId == sid }
            crashes.entries.removeIf { it.value.sessionId == sid }
            annotations.entries.removeIf { it.value.sessionId == sid }
            logs.entries.removeIf { it.value.sessionId == sid }
        }
        expiredIds.size
    }

    override suspend fun deleteAll() = synchronized(lock) {
        sessions.clear()
        timeline.clear()
        crashes.clear()
        annotations.clear()
        logs.clear()
    }

    override suspend fun upsertTimelineEvent(event: TimelineEventEntity) = synchronized(lock) {
        timeline[event.id] = event
    }

    override suspend fun getTimelineForSession(sessionId: String): List<TimelineEventEntity> = synchronized(lock) {
        timeline.values.filter { it.sessionId == sessionId }.sortedBy { it.timestampMs }
    }

    override suspend fun upsertCrashes(crashes: List<CrashEvidenceEntity>) = synchronized(lock) {
        crashes.forEach { this.crashes[it.id] = it }
    }

    override suspend fun getCrashesForSession(sessionId: String?): List<CrashEvidenceEntity> = synchronized(lock) {
        crashes.values
            .filter { sessionId == null || it.sessionId == sessionId }
            .sortedByDescending { it.timestampMs }
    }

    override suspend fun updateCrashPackage(crashId: String, packageName: String): CrashEvidenceEntity? = synchronized(lock) {
        val existing = crashes[crashId] ?: return@synchronized null
        val updated = existing.copy(packageName = packageName)
        crashes[crashId] = updated
        updated
    }

    override suspend fun upsertAnnotation(annotation: AnnotationEntity) = synchronized(lock) {
        annotations[annotation.id] = annotation
    }

    override suspend fun getAnnotationsForSession(sessionId: String): List<AnnotationEntity> = synchronized(lock) {
        annotations.values.filter { it.sessionId == sessionId }.sortedBy { it.timestampMs }
    }

    override suspend fun getAnnotationById(annotationId: String): AnnotationEntity? = synchronized(lock) {
        annotations[annotationId]
    }

    override suspend fun deleteAnnotationById(annotationId: String) = synchronized(lock) {
        annotations.remove(annotationId)
        Unit
    }

    override suspend fun saveBoundedLogs(sessionId: String, logs: List<BoundedLogEntity>) = synchronized(lock) {
        logs.takeLast(2000).forEach { this.logs[it.id] = it }
        val sessionLogs = this.logs.values
            .filter { it.sessionId == sessionId }
            .sortedBy { it.timestampMs }
        if (sessionLogs.size > 2000) {
            val dropCount = sessionLogs.size - 2000
            sessionLogs.take(dropCount).forEach { this.logs.remove(it.id) }
        }
    }

    override suspend fun getLogsForSession(sessionId: String, limit: Int): List<BoundedLogEntity> = synchronized(lock) {
        logs.values.filter { it.sessionId == sessionId }.sortedBy { it.timestampMs }.take(limit)
    }

    override suspend fun clearLogs(sessionId: String?) = synchronized(lock) {
        if (sessionId == null) logs.clear()
        else logs.entries.removeIf { it.value.sessionId == sessionId }
        Unit
    }
}
