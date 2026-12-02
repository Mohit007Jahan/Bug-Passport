package com.bugpassport.logcollector

import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

enum class LogPriority(val code: String, val level: Int) {
    V("V", 2),
    D("D", 3),
    I("I", 4),
    W("W", 5),
    E("E", 6),
    F("F", 7);

    companion object {
        fun fromChar(c: String): LogPriority = when (c.uppercase(Locale.US)) {
            "V" -> V
            "D" -> D
            "I" -> I
            "W" -> W
            "E" -> E
            "F", "A" -> F
            else -> I
        }
    }
}

data class ParsedLogEntry(
    val id: String,
    val timestampMs: Long,
    val formattedTime: String,
    val pid: Int,
    val tid: Int,
    val priority: LogPriority,
    val tag: String,
    val message: String,
    val buffer: String
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("timestampMs", timestampMs)
        put("formattedTime", formattedTime)
        put("pid", pid)
        put("tid", tid)
        put("priority", priority.code)
        put("tag", tag)
        put("message", message)
        put("buffer", buffer)
    }
}

/**
 * Parses Android `logcat -v threadtime` lines cleanly, tolerating malformed lines
 * and missing timestamps without throwing.
 */
object LogParser {

    // Example: 11-30 14:22:01.123  4120  4155 E AndroidRuntime: FATAL EXCEPTION: main
    private val THREADTIME_REGEX = Regex(
        """^(\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2}\.\d{3})\s+(\d+)\s+(\d+)\s+([VDIWEFAS])\s+([^:]+?)\s*:\s*(.*)$"""
    )

    private val THREADTIME_FMT = object : ThreadLocal<SimpleDateFormat>() {
        override fun initialValue(): SimpleDateFormat =
            SimpleDateFormat("yyyy-MM-dd HH:mm:ss.SSS", Locale.US).apply {
                isLenient = false
            }
    }

    private val TIME_ONLY_FMT = object : ThreadLocal<SimpleDateFormat>() {
        override fun initialValue(): SimpleDateFormat =
            SimpleDateFormat("HH:mm:ss.SSS", Locale.US)
    }

    @Volatile
    private var cachedYear: Int = Calendar.getInstance().get(Calendar.YEAR)

    @Volatile
    private var cachedYearCheckedAtMs: Long = System.currentTimeMillis()

    fun currentYear(): Int {
        val now = System.currentTimeMillis()
        if (now - cachedYearCheckedAtMs > 60_000L) {
            cachedYear = Calendar.getInstance().get(Calendar.YEAR)
            cachedYearCheckedAtMs = now
        }
        return cachedYear
    }

    fun parseBatch(
        rawPairs: List<Pair<String, String>>,
        year: Int = currentYear(),
        fallbackTimeMs: Long = System.currentTimeMillis()
    ): List<ParsedLogEntry> {
        if (rawPairs.isEmpty()) return emptyList()
        val seenKeysInPoll = HashMap<String, Int>(rawPairs.size)
        val result = ArrayList<ParsedLogEntry>(rawPairs.size)
        var lastAnchorMs = fallbackTimeMs
        var unstructuredOffset = 0

        for ((buf, line) in rawPairs) {
            val trimmed = line.trimEnd('\r', '\n')
            if (trimmed.isBlank() || trimmed.startsWith("--------- beginning of")) {
                continue
            }
            val match = THREADTIME_REGEX.matchEntire(trimmed)
            if (match != null) {
                val datePart = match.groupValues[1]
                val timePart = match.groupValues[2]
                val pid = match.groupValues[3].toIntOrNull() ?: 0
                val tid = match.groupValues[4].toIntOrNull() ?: 0
                val prio = LogPriority.fromChar(match.groupValues[5])
                val tag = match.groupValues[6].trim().ifEmpty { "Unknown" }
                val message = match.groupValues[7]

                val parsedMs = parseThreadtimeTimestamp(year, datePart, timePart) ?: fallbackTimeMs
                lastAnchorMs = parsedMs
                unstructuredOffset = 0

                val baseKey = "${parsedMs}_${pid}_${tid}_${prio.code}_${tag.hashCode()}_${message.hashCode()}"
                val occ = seenKeysInPoll.getOrDefault(baseKey, 0)
                seenKeysInPoll[baseKey] = occ + 1
                val id = if (occ == 0) baseKey else "${baseKey}_$occ"

                result.add(
                    ParsedLogEntry(
                        id = id,
                        timestampMs = parsedMs,
                        formattedTime = timePart,
                        pid = pid,
                        tid = tid,
                        priority = prio,
                        tag = tag,
                        message = message,
                        buffer = buf
                    )
                )
            } else {
                // Anchor unstructured continuation lines to preceding structured log timestamp so
                // repeated `logcat -d` polls generate deterministic IDs instead of re-adding duplicates.
                unstructuredOffset += 1
                val anchorTime = lastAnchorMs
                val baseKey = "${anchorTime}_0_0_${unstructuredOffset}_${trimmed.hashCode()}"
                val occ = seenKeysInPoll.getOrDefault(baseKey, 0)
                seenKeysInPoll[baseKey] = occ + 1
                val id = if (occ == 0) baseKey else "${baseKey}_$occ"

                result.add(
                    ParsedLogEntry(
                        id = id,
                        timestampMs = anchorTime,
                        formattedTime = formatTimeOnly(anchorTime),
                        pid = 0,
                        tid = 0,
                        priority = inferPriorityFromUnstructuredLine(trimmed),
                        tag = "Unparsed",
                        message = trimmed,
                        buffer = buf
                    )
                )
            }
        }
        return result
    }

    fun parseLine(
        rawLine: String,
        buffer: String = "main",
        year: Int = currentYear(),
        fallbackTimeMs: Long = System.currentTimeMillis(),
        sequence: Long = 0L
    ): ParsedLogEntry? {
        val trimmed = rawLine.trimEnd('\r', '\n')
        if (trimmed.isBlank() || trimmed.startsWith("--------- beginning of")) {
            return null
        }

        val match = THREADTIME_REGEX.matchEntire(trimmed)
        if (match != null) {
            val datePart = match.groupValues[1]
            val timePart = match.groupValues[2]
            val pid = match.groupValues[3].toIntOrNull() ?: 0
            val tid = match.groupValues[4].toIntOrNull() ?: 0
            val prio = LogPriority.fromChar(match.groupValues[5])
            val tag = match.groupValues[6].trim().ifEmpty { "Unknown" }
            val message = match.groupValues[7]

            val parsedMs = parseThreadtimeTimestamp(year, datePart, timePart) ?: fallbackTimeMs
            val id = "${parsedMs}_${pid}_${tid}_${prio.code}_${tag.hashCode()}_${message.hashCode()}"

            return ParsedLogEntry(
                id = id,
                timestampMs = parsedMs,
                formattedTime = timePart,
                pid = pid,
                tid = tid,
                priority = prio,
                tag = tag,
                message = message,
                buffer = buffer
            )
        }

        // Malformed or continuation line without standard threadtime header
        val fallbackFormatted = formatTimeOnly(fallbackTimeMs)
        return ParsedLogEntry(
            id = "${fallbackTimeMs}_0_0_${sequence}_${trimmed.hashCode()}",
            timestampMs = fallbackTimeMs,
            formattedTime = fallbackFormatted,
            pid = 0,
            tid = 0,
            priority = inferPriorityFromUnstructuredLine(trimmed),
            tag = "Unparsed",
            message = trimmed,
            buffer = buffer
        )
    }

    private fun parseThreadtimeTimestamp(year: Int, mmDd: String, hhMmSsMmm: String): Long? {
        return try {
            THREADTIME_FMT.get()?.parse("$year-$mmDd $hhMmSsMmm")?.time
        } catch (_: Exception) {
            null
        }
    }

    private fun formatTimeOnly(ms: Long): String {
        return TIME_ONLY_FMT.get()?.format(ms) ?: ms.toString()
    }

    private fun inferPriorityFromUnstructuredLine(line: String): LogPriority {
        return when {
            line.contains("FATAL EXCEPTION", ignoreCase = true) -> LogPriority.F
            line.contains("Fatal signal", ignoreCase = true) -> LogPriority.F
            line.contains("Exception", ignoreCase = false) -> LogPriority.E
            else -> LogPriority.I
        }
    }
}
