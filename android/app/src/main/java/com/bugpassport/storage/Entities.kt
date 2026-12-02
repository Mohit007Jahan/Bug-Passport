package com.bugpassport.storage

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "investigations")
data class InvestigationEntity(
    @PrimaryKey val id: String,
    val title: String,
    val problemDescription: String,
    val reproductionSteps: String,
    val targetPackageName: String?,
    val status: String,
    val startedAtMs: Long,
    val endedAtMs: Long?,
    val selectedSourcesJson: String,
    val shizukuStateAtStart: String,
    val privilegeAtStart: String,
    val deviceInfoJson: String,
    val logCount: Int,
    val errorCount: Int,
    val crashCount: Int,
    val annotationCount: Int,
    val collectionWarningsJson: String,
    val summary: String
)

@Entity(tableName = "timeline_events")
data class TimelineEventEntity(
    @PrimaryKey val id: String,
    val sessionId: String,
    val timestampMs: Long,
    val category: String,
    val title: String,
    val description: String,
    val severity: String,
    val evidenceRefId: String?
)

@Entity(tableName = "crash_evidence")
data class CrashEvidenceEntity(
    @PrimaryKey val id: String,
    val sessionId: String,
    val packageName: String?,
    val processName: String?,
    val timestampMs: Long,
    val category: String,
    val title: String,
    val stackTrace: String,
    val contextLogsJson: String,
    val confidence: String,
    val confidenceReason: String,
    val missingInformationJson: String
)

@Entity(tableName = "annotations")
data class AnnotationEntity(
    @PrimaryKey val id: String,
    val sessionId: String,
    val timestampMs: Long,
    val updatedAtMs: Long,
    val note: String,
    val linkedEventId: String?,
    val screenshotUri: String?,
    val screenshotLabel: String?
)

@Entity(tableName = "bounded_logs")
data class BoundedLogEntity(
    @PrimaryKey val id: String,
    val sessionId: String,
    val timestampMs: Long,
    val formattedTime: String,
    val pid: Int,
    val tid: Int,
    val priority: String,
    val tag: String,
    val message: String,
    val buffer: String
)
