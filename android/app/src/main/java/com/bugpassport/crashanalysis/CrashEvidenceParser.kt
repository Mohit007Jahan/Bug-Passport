package com.bugpassport.crashanalysis

import com.bugpassport.logcollector.LogPriority
import com.bugpassport.logcollector.ParsedLogEntry
import org.json.JSONArray
import org.json.JSONObject

enum class CrashCategory {
    JAVA_EXCEPTION,
    KOTLIN_EXCEPTION,
    FATAL_ERROR,
    NATIVE_CRASH,
    ANR,
    PROCESS_TERMINATION,
    UNKNOWN
}

enum class EvidenceConfidence {
    CONFIRMED,
    POSSIBLE,
    UNKNOWN
}

data class CrashEvidenceRecord(
    val id: String,
    val sessionId: String,
    val packageName: String?,
    val processName: String?,
    val timestampMs: Long,
    val category: CrashCategory,
    val title: String,
    val stackTrace: String,
    val contextLogs: List<String>,
    val confidence: EvidenceConfidence,
    val confidenceReason: String,
    val missingInformation: List<String>
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("sessionId", sessionId)
        put("packageName", packageName ?: JSONObject.NULL)
        put("processName", processName ?: JSONObject.NULL)
        put("timestampMs", timestampMs)
        put("category", category.name)
        put("title", title)
        put("stackTrace", stackTrace)
        put("contextLogs", JSONArray(contextLogs))
        put("confidence", confidence.name)
        put("confidenceReason", confidenceReason)
        put("missingInformation", JSONArray(missingInformation))
    }
}

/**
 * Extracts structured crash, ANR, native signal, and process termination evidence
 * from collected log entries without fabricating causes.
 */
object CrashEvidenceParser {

    private val PROCESS_REGEX = Regex("""Process:\s*([a-zA-Z0-9_.:-]+)""")
    private val ANR_REGEX = Regex("""ANR in\s+([a-zA-Z0-9_.:-]+)""")
    private val DIED_REGEX = Regex("""Process\s+([a-zA-Z0-9_.:-]+)\s+\(pid\s+\d+\)\s+has died""", RegexOption.IGNORE_CASE)

    fun analyze(
        sessionId: String,
        entries: List<ParsedLogEntry>,
        shizukuAuthorized: Boolean
    ): List<CrashEvidenceRecord> {
        if (entries.isEmpty()) return emptyList()

        val results = mutableListOf<CrashEvidenceRecord>()
        var i = 0
        while (i < entries.size) {
            val entry = entries[i]
            val msg = entry.message

            when {
                msg.contains("FATAL EXCEPTION:", ignoreCase = false) -> {
                    val block = collectContiguousBlock(entries, i, entry.pid, entry.tag)
                    val combined = block.joinToString("\n") { it.message }
                    val proc = PROCESS_REGEX.find(combined)?.groupValues?.get(1)
                    val pkg = proc?.substringBefore(':')
                    val isKotlin = combined.contains("kotlin.", ignoreCase = true) ||
                        combined.contains(".kt:", ignoreCase = false)
                    val category = if (isKotlin) CrashCategory.KOTLIN_EXCEPTION else CrashCategory.JAVA_EXCEPTION
                    val excLine = block.firstOrNull {
                        it.message.contains("Exception") || it.message.contains("Error")
                    }?.message ?: msg

                    results.add(
                        CrashEvidenceRecord(
                            id = "crash_${category.name}_${entry.timestampMs}_${entry.pid}_${excLine.take(40).hashCode()}",
                            sessionId = sessionId,
                            packageName = pkg,
                            processName = proc,
                            timestampMs = entry.timestampMs,
                            category = category,
                            title = excLine.take(180),
                            stackTrace = combined,
                            contextLogs = extractContext(entries, i),
                            confidence = EvidenceConfidence.CONFIRMED,
                            confidenceReason = "Direct FATAL EXCEPTION and stack trace observed in logcat.",
                            missingInformation = missingHints(shizukuAuthorized, pkg)
                        )
                    )
                    i += block.size
                    continue
                }

                msg.contains("Fatal signal ", ignoreCase = false) ||
                    msg.contains("Build fingerprint:", ignoreCase = false) -> {
                    val block = collectContiguousBlock(entries, i, entry.pid, entry.tag, maxLines = 40)
                    val combined = block.joinToString("\n") { it.message }
                    results.add(
                        CrashEvidenceRecord(
                            id = "crash_native_${entry.timestampMs}_${entry.pid}_${msg.take(40).hashCode()}",
                            sessionId = sessionId,
                            packageName = null,
                            processName = extractNativeProcess(combined),
                            timestampMs = entry.timestampMs,
                            category = CrashCategory.NATIVE_CRASH,
                            title = msg.take(180),
                            stackTrace = combined,
                            contextLogs = extractContext(entries, i),
                            confidence = EvidenceConfidence.CONFIRMED,
                            confidenceReason = "Native fatal signal / DEBUG backtrace directly observed.",
                            missingInformation = missingHints(shizukuAuthorized, null)
                        )
                    )
                    i += block.size
                    continue
                }

                ANR_REGEX.containsMatchIn(msg) -> {
                    val pkg = ANR_REGEX.find(msg)?.groupValues?.get(1)?.substringBefore('/')
                    val block = collectContiguousBlock(entries, i, entry.pid, entry.tag, maxLines = 15)
                    results.add(
                        CrashEvidenceRecord(
                            id = "crash_anr_${entry.timestampMs}_${(pkg ?: "").hashCode()}",
                            sessionId = sessionId,
                            packageName = pkg,
                            processName = pkg,
                            timestampMs = entry.timestampMs,
                            category = CrashCategory.ANR,
                            title = msg.take(180),
                            stackTrace = block.joinToString("\n") { it.message },
                            contextLogs = extractContext(entries, i),
                            confidence = EvidenceConfidence.CONFIRMED,
                            confidenceReason = "ANR marker observed in system/ActivityManager log output.",
                            missingInformation = listOf("Full main-thread ANR trace (/data/anr) requires shell/dropbox read.")
                        )
                    )
                    i += block.size
                    continue
                }

                DIED_REGEX.containsMatchIn(msg) -> {
                    val proc = DIED_REGEX.find(msg)?.groupValues?.get(1)
                    results.add(
                        CrashEvidenceRecord(
                            id = "crash_died_${entry.timestampMs}_${(proc ?: "").hashCode()}",
                            sessionId = sessionId,
                            packageName = proc?.substringBefore(':'),
                            processName = proc,
                            timestampMs = entry.timestampMs,
                            category = CrashCategory.PROCESS_TERMINATION,
                            title = msg.take(180),
                            stackTrace = msg,
                            contextLogs = extractContext(entries, i),
                            confidence = EvidenceConfidence.POSSIBLE,
                            confidenceReason = "Process termination was observed, but no exception stack trace accompanied it (could be LMK, user force-stop, or crash).",
                            missingInformation = listOf("Stack trace not present at termination line; check preceding logs or dropbox.")
                        )
                    )
                }

                entry.priority == LogPriority.F -> {
                    results.add(
                        CrashEvidenceRecord(
                            id = "crash_fatal_${entry.timestampMs}_${entry.pid}_${msg.take(40).hashCode()}",
                            sessionId = sessionId,
                            packageName = null,
                            processName = null,
                            timestampMs = entry.timestampMs,
                            category = CrashCategory.FATAL_ERROR,
                            title = "${entry.tag}: ${msg.take(150)}",
                            stackTrace = msg,
                            contextLogs = extractContext(entries, i),
                            confidence = EvidenceConfidence.CONFIRMED,
                            confidenceReason = "Fatal-priority log entry recorded directly.",
                            missingInformation = missingHints(shizukuAuthorized, null)
                        )
                    )
                }
            }
            i += 1
        }
        return results
    }

    private fun collectContiguousBlock(
        entries: List<ParsedLogEntry>,
        startIdx: Int,
        pid: Int,
        tag: String,
        maxLines: Int = 60
    ): List<ParsedLogEntry> {
        val block = mutableListOf(entries[startIdx])
        var idx = startIdx + 1
        while (idx < entries.size && block.size < maxLines) {
            val next = entries[idx]
            val sameOrigin = (next.pid == pid && next.tag == tag) || next.pid == 0
            if (!sameOrigin) break
            block.add(next)
            idx += 1
        }
        return block
    }

    private fun extractContext(entries: List<ParsedLogEntry>, index: Int): List<String> {
        val from = maxOf(0, index - 5)
        val to = minOf(entries.size, index + 3)
        return entries.subList(from, to).map { "${it.formattedTime} ${it.priority.code}/${it.tag}: ${it.message}" }
    }

    private fun extractNativeProcess(text: String): String? {
        val match = Regex("""\bprocess\s+([a-zA-Z0-9_.:-]+)""", RegexOption.IGNORE_CASE).find(text)
        return match?.groupValues?.get(1)
    }

    private fun missingHints(shizukuAuthorized: Boolean, packageName: String?): List<String> {
        val list = mutableListOf<String>()
        if (!shizukuAuthorized) {
            list.add("System-wide logs and DropBox crash archives unavailable without Shizuku.")
        }
        if (packageName == null) {
            list.add("Target package could not be unambiguously resolved; you can select it manually.")
        }
        return list
    }
}
