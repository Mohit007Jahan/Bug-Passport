package com.bugpassport.storage

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query

@Dao
interface BugPassportDao {

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertSession(session: InvestigationEntity)

    @Query("SELECT * FROM investigations ORDER BY startedAtMs DESC")
    suspend fun getAllSessions(): List<InvestigationEntity>

    @Query("SELECT * FROM investigations WHERE id = :sessionId LIMIT 1")
    suspend fun getSessionById(sessionId: String): InvestigationEntity?

    @Query("SELECT * FROM investigations WHERE status = 'ACTIVE' ORDER BY startedAtMs DESC LIMIT 1")
    suspend fun getActiveSession(): InvestigationEntity?

    @Query("DELETE FROM investigations WHERE id = :sessionId")
    suspend fun deleteSessionById(sessionId: String)

    @Query("DELETE FROM investigations WHERE startedAtMs < :cutoffMs AND status != 'ACTIVE'")
    suspend fun deleteSessionsOlderThan(cutoffMs: Long): Int

    @Query("DELETE FROM investigations")
    suspend fun deleteAllSessions()

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertTimelineEvent(event: TimelineEventEntity)

    @Query("SELECT * FROM timeline_events WHERE sessionId = :sessionId ORDER BY timestampMs ASC")
    suspend fun getTimelineForSession(sessionId: String): List<TimelineEventEntity>

    @Query("DELETE FROM timeline_events WHERE sessionId = :sessionId")
    suspend fun deleteTimelineForSession(sessionId: String)

    @Query("DELETE FROM timeline_events")
    suspend fun deleteAllTimelineEvents()

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertCrashes(crashes: List<CrashEvidenceEntity>)

    @Query("SELECT * FROM crash_evidence WHERE sessionId = :sessionId ORDER BY timestampMs DESC")
    suspend fun getCrashesForSession(sessionId: String): List<CrashEvidenceEntity>

    @Query("SELECT * FROM crash_evidence ORDER BY timestampMs DESC")
    suspend fun getAllCrashes(): List<CrashEvidenceEntity>

    @Query("UPDATE crash_evidence SET packageName = :packageName WHERE id = :crashId")
    suspend fun updateCrashPackage(crashId: String, packageName: String)

    @Query("SELECT * FROM crash_evidence WHERE id = :crashId LIMIT 1")
    suspend fun getCrashById(crashId: String): CrashEvidenceEntity?

    @Query("DELETE FROM crash_evidence WHERE sessionId = :sessionId")
    suspend fun deleteCrashesForSession(sessionId: String)

    @Query("DELETE FROM crash_evidence")
    suspend fun deleteAllCrashes()

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAnnotation(annotation: AnnotationEntity)

    @Query("SELECT * FROM annotations WHERE sessionId = :sessionId ORDER BY timestampMs ASC")
    suspend fun getAnnotationsForSession(sessionId: String): List<AnnotationEntity>

    @Query("SELECT * FROM annotations WHERE id = :annotationId LIMIT 1")
    suspend fun getAnnotationById(annotationId: String): AnnotationEntity?

    @Query("DELETE FROM annotations WHERE id = :annotationId")
    suspend fun deleteAnnotationById(annotationId: String)

    @Query("DELETE FROM annotations WHERE sessionId = :sessionId")
    suspend fun deleteAnnotationsForSession(sessionId: String)

    @Query("DELETE FROM annotations")
    suspend fun deleteAllAnnotations()

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertLogs(logs: List<BoundedLogEntity>)

    @Query("SELECT * FROM bounded_logs WHERE sessionId = :sessionId ORDER BY timestampMs ASC LIMIT :limit")
    suspend fun getLogsForSession(sessionId: String, limit: Int = 2000): List<BoundedLogEntity>

    @Query(
        "DELETE FROM bounded_logs WHERE sessionId = :sessionId AND id NOT IN (" +
            "SELECT id FROM bounded_logs WHERE sessionId = :sessionId ORDER BY timestampMs DESC LIMIT :maxRows)"
    )
    suspend fun pruneLogsForSession(sessionId: String, maxRows: Int = 2000)

    @Query("DELETE FROM bounded_logs WHERE sessionId = :sessionId")
    suspend fun deleteLogsForSession(sessionId: String)

    @Query("DELETE FROM bounded_logs")
    suspend fun deleteAllLogs()
}
