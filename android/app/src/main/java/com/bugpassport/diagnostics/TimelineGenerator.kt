package com.bugpassport.diagnostics

import org.json.JSONObject

enum class TimelineCategory {
    SESSION_STARTED,
    SESSION_STOPPED,
    CRASH_DETECTED,
    ERROR_DETECTED,
    SHIZUKU_DISCONNECTED,
    SOURCE_UNAVAILABLE,
    APP_SELECTED,
    ANNOTATION_ADDED,
    EXPORT_CREATED
}

enum class TimelineSeverity {
    INFO,
    WARNING,
    ERROR,
    CRITICAL
}

data class TimelineEventRecord(
    val id: String,
    val sessionId: String,
    val timestampMs: Long,
    val category: TimelineCategory,
    val title: String,
    val description: String,
    val severity: TimelineSeverity,
    val evidenceRefId: String? = null
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("sessionId", sessionId)
        put("timestampMs", timestampMs)
        put("category", category.name)
        put("title", title)
        put("description", description)
        put("severity", severity.name)
        if (evidenceRefId != null) put("evidenceRefId", evidenceRefId)
    }
}

object TimelineGenerator {

    fun orderChronologically(events: List<TimelineEventRecord>): List<TimelineEventRecord> {
        return events.sortedWith(
            compareBy<TimelineEventRecord> { it.timestampMs }.thenBy { it.id }
        )
    }
}
