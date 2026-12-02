package com.bugpassport.reportgenerator

import com.bugpassport.security.RedactionConfig
import com.bugpassport.security.RedactionEngine
import com.bugpassport.security.RedactionResult
import com.bugpassport.storage.AnnotationEntity
import com.bugpassport.storage.BoundedLogEntity
import com.bugpassport.storage.CrashEvidenceEntity
import com.bugpassport.storage.InvestigationEntity
import com.bugpassport.storage.TimelineEventEntity
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class BuiltReport(
    val reportId: String,
    val sessionId: String,
    val title: String,
    val createdAtMs: Long,
    val plainText: String,
    val jsonContent: String,
    val selectedLogsText: String,
    val timelineJson: String,
    val metadataJson: String,
    val redactionResult: RedactionResult,
    val warnings: List<String>
) {
    fun toPreviewJson(): JSONObject = JSONObject().apply {
        put("reportId", reportId)
        put("sessionId", sessionId)
        put("title", title)
        put("createdAtMs", createdAtMs)
        put("plainText", plainText)
        put("jsonContent", jsonContent)
        put("redactionFindingsCount", redactionResult.totalReplacements)
        put("warnings", JSONArray(warnings))
    }
}

object ReportGenerator {

    private const val MAX_LOG_EXCERPT_LINES = 500

    fun build(
        session: InvestigationEntity,
        crashes: List<CrashEvidenceEntity>,
        timeline: List<TimelineEventEntity>,
        annotations: List<AnnotationEntity>,
        logs: List<BoundedLogEntity>,
        capabilitiesUsed: List<String>,
        redactionConfig: RedactionConfig,
        createdAtMs: Long = System.currentTimeMillis()
    ): BuiltReport {
        val reportId = "BP-${session.id}-$createdAtMs"
        val deviceObj = try {
            if (session.deviceInfoJson.isBlank()) JSONObject() else JSONObject(session.deviceInfoJson)
        } catch (_: Exception) {
            JSONObject()
        }
        val warnings = mutableListOf<String>()
        val warningsArr = try {
            JSONArray(session.collectionWarningsJson)
        } catch (_: Exception) {
            JSONArray()
        }
        for (i in 0 until warningsArr.length()) {
            warnings.add(warningsArr.getString(i))
        }

        val limitations = mutableListOf<String>()
        if (session.shizukuStateAtStart != "AUTHORIZED") {
            limitations.add("Shizuku was ${session.shizukuStateAtStart}; system-wide logcat and dropbox crash archives could not be collected.")
        }
        if (logs.isEmpty()) {
            limitations.add("No persisted log excerpt lines are attached to this session.")
        }
        limitations.add("Automated redaction is heuristic and cannot guarantee 100% anonymization; review before sharing.")

        val boundedLogs = logs.takeLast(MAX_LOG_EXCERPT_LINES)
        val rawSelectedLogs = if (boundedLogs.isEmpty()) {
            "No diagnostic logs captured or retained for this session."
        } else {
            boundedLogs.joinToString("\n") {
                "${it.formattedTime} ${it.pid}/${it.tid} ${it.priority}/${it.tag}: ${it.message}"
            }
        }

        val rawPlainText = buildString {
            appendLine("============================================================")
            appendLine("BUG PASSPORT DIAGNOSTIC REPORT")
            appendLine("============================================================")
            appendLine("Title: ${session.title}")
            appendLine("Report ID: $reportId")
            appendLine("Session ID: ${session.id}")
            appendLine("Created At: ${formatIso(createdAtMs)}")
            appendLine("Device Model: ${deviceObj.optString("manufacturer", "Unknown")} ${deviceObj.optString("model", "Unknown")}")
            appendLine("Android Version: ${deviceObj.optString("androidVersion", "Unknown")} (API ${deviceObj.optInt("apiLevel", 0)})")
            appendLine("Bug Passport Version: ${deviceObj.optString("appVersionName", "1.0.0")}")
            appendLine("Shizuku Status During Collection: ${session.shizukuStateAtStart} (${session.privilegeAtStart})")
            appendLine("Diagnostic Capabilities Used: ${capabilitiesUsed.joinToString(", ").ifEmpty { "Standard" }}")
            appendLine()
            appendLine("[USER-PROVIDED INFORMATION]")
            appendLine("Target Package: ${session.targetPackageName ?: "Unspecified / System-wide"}")
            appendLine("Problem Description:")
            appendLine(session.problemDescription.ifBlank { "Not provided by user." })
            appendLine("Reproduction Steps:")
            appendLine(session.reproductionSteps.ifBlank { "Not provided by user." })
            appendLine("User Annotations (${annotations.size}):")
            if (annotations.isEmpty()) {
                appendLine("  (none)")
            } else {
                annotations.forEach { ann ->
                    appendLine("  - [${formatIso(ann.timestampMs)}] ${ann.note}")
                    if (!ann.screenshotLabel.isNullOrBlank()) {
                        appendLine("    Screenshot attachment: ${ann.screenshotLabel}")
                    }
                }
            }
            appendLine()
            appendLine("[AUTOMATICALLY GENERATED SUMMARY]")
            appendLine(session.summary)
            appendLine()
            appendLine("[DIRECTLY COLLECTED EVIDENCE]")
            appendLine("Timeline (${timeline.size} event(s)):")
            if (timeline.isEmpty()) {
                appendLine("  (none)")
            } else {
                timeline.forEach { ev ->
                    appendLine("  - [${formatIso(ev.timestampMs)}] [${ev.severity}] ${ev.category}: ${ev.title} — ${ev.description}")
                }
            }
            appendLine()
            appendLine("Crash Evidence (${crashes.size} record(s)):")
            if (crashes.isEmpty()) {
                appendLine("  (none observed)")
            } else {
                crashes.forEach { c ->
                    appendLine("  * Category: ${c.category} | Confidence: ${c.confidence}")
                    appendLine("    Suspected Package: ${c.packageName ?: "Uncertain"}")
                    appendLine("    Title: ${c.title}")
                    appendLine("    Confidence Basis: ${c.confidenceReason}")
                    appendLine("    Stack Trace:")
                    c.stackTrace.lines().forEach { line -> appendLine("      $line") }
                }
            }
            appendLine()
            appendLine("Selected Diagnostic Logs (${boundedLogs.size} line(s)):")
            appendLine(rawSelectedLogs)
            appendLine()
            appendLine("[POSSIBLE INTERPRETATIONS & EVIDENCE LIMITATIONS]")
            appendLine("Collection Warnings:")
            if (warnings.isEmpty()) appendLine("  (none)") else warnings.forEach { appendLine("  - $it") }
            appendLine("Evidence Limitations:")
            limitations.forEach { appendLine("  - $it") }
        }

        val redactedPlain = RedactionEngine.redact(rawPlainText, redactionConfig, "PlainTextReport")
        val redactedLogs = RedactionEngine.redact(rawSelectedLogs, redactionConfig, "SelectedLogs")

        val timelineArray = JSONArray().apply {
            timeline.forEach { ev ->
                put(JSONObject().apply {
                    put("id", ev.id)
                    put("timestampMs", ev.timestampMs)
                    put("category", ev.category)
                    put("title", RedactionEngine.redact(ev.title, redactionConfig).redactedText)
                    put("description", RedactionEngine.redact(ev.description, redactionConfig).redactedText)
                    put("severity", ev.severity)
                })
            }
        }

        val metadataObj = JSONObject().apply {
            put("reportId", reportId)
            put("sessionId", session.id)
            put("title", session.title)
            put("createdAtMs", createdAtMs)
            put("device", deviceObj)
            put("shizukuStatus", session.shizukuStateAtStart)
            put("privilegeLevel", session.privilegeAtStart)
            put("capabilitiesUsed", JSONArray(capabilitiesUsed))
            put("redactionSummary", JSONObject().apply {
                put("totalReplacements", redactedPlain.totalReplacements)
                put("disclaimer", "Automated redaction does not guarantee complete anonymization.")
            })
        }

        val fullJsonObj = JSONObject().apply {
            put("metadata", metadataObj)
            put("userProvided", JSONObject().apply {
                put("targetPackageName", session.targetPackageName ?: JSONObject.NULL)
                put("problemDescription", RedactionEngine.redact(session.problemDescription, redactionConfig).redactedText)
                put("reproductionSteps", RedactionEngine.redact(session.reproductionSteps, redactionConfig).redactedText)
                put("annotations", JSONArray().apply {
                    annotations.forEach { ann ->
                        put(JSONObject().apply {
                            put("timestampMs", ann.timestampMs)
                            put("note", RedactionEngine.redact(ann.note, redactionConfig).redactedText)
                            put("screenshotLabel", ann.screenshotLabel ?: JSONObject.NULL)
                        })
                    }
                })
            })
            put("generatedSummary", session.summary)
            put("collectedEvidence", JSONObject().apply {
                put("timeline", timelineArray)
                put("crashes", JSONArray().apply {
                    crashes.forEach { c ->
                        put(JSONObject().apply {
                            put("id", c.id)
                            put("category", c.category)
                            put("confidence", c.confidence)
                            put("confidenceReason", c.confidenceReason)
                            put("packageName", c.packageName ?: JSONObject.NULL)
                            put("title", RedactionEngine.redact(c.title, redactionConfig).redactedText)
                            put("stackTrace", RedactionEngine.redact(c.stackTrace, redactionConfig).redactedText)
                        })
                    }
                })
                put("selectedLogsLineCount", boundedLogs.size)
            })
            put("limitationsAndWarnings", JSONObject().apply {
                put("collectionWarnings", JSONArray(warnings))
                put("evidenceLimitations", JSONArray(limitations))
            })
        }

        val finalPlainWithRedactionSummary = buildString {
            append(redactedPlain.redactedText)
            appendLine()
            appendLine("[REDACTION SUMMARY]")
            appendLine("Automated replacements applied: ${redactedPlain.totalReplacements}")
        }

        return BuiltReport(
            reportId = reportId,
            sessionId = session.id,
            title = session.title,
            createdAtMs = createdAtMs,
            plainText = finalPlainWithRedactionSummary,
            jsonContent = fullJsonObj.toString(2),
            selectedLogsText = redactedLogs.redactedText,
            timelineJson = timelineArray.toString(2),
            metadataJson = metadataObj.toString(2),
            redactionResult = redactedPlain,
            warnings = warnings
        )
    }

    private fun formatIso(ms: Long): String {
        val fmt = SimpleDateFormat("yyyy-MM-dd HH:mm:ss z", Locale.US)
        return fmt.format(Date(ms))
    }
}
