package com.bugpassport.logcollector

import android.os.Process
import com.bugpassport.shizuku.DiagnosticCommandId
import com.bugpassport.shizuku.ShizukuConnectionState
import com.bugpassport.shizuku.ShizukuManager
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.util.concurrent.CopyOnWriteArraySet
import java.util.concurrent.TimeUnit

interface LogLineSource {
    suspend fun fetchRecentLines(useSystemBuffers: Boolean): Result<List<Pair<String, String>>>
}

interface ResettableLogLineSource : LogLineSource {
    fun resetCursor()
}

class AndroidLogLineSource(private val shizukuManager: ShizukuManager) : ResettableLogLineSource {

    companion object {
        private val LINE_TS_REGEX = Regex("""^(\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\.\d{3})\s+""")
    }

    @Volatile
    private var mainCursor: String? = null

    @Volatile
    private var crashCursor: String? = null

    @Volatile
    private var ownCursor: String? = null

    @Volatile
    private var sinceSupported: Boolean = true

    override fun resetCursor() {
        mainCursor = null
        crashCursor = null
        ownCursor = null
    }

    override suspend fun fetchRecentLines(useSystemBuffers: Boolean): Result<List<Pair<String, String>>> {
        return try {
            val status = shizukuManager.getStatusSnapshot()
            if (useSystemBuffers && status.connectionState == ShizukuConnectionState.AUTHORIZED) {
                val mainArgs = JSONObject().apply {
                    put("buffer", "main")
                    put("lines", 200)
                    val cur = mainCursor
                    if (sinceSupported && cur != null) put("since", cur)
                }.toString()

                var mainRes = shizukuManager.executePrivilegedCommand(
                    DiagnosticCommandId.LOGCAT_SNAPSHOT,
                    mainArgs
                )

                // Fallback cleanly if `-T` cursor flag is rejected by an OEM logcat binary
                if (mainRes.exitCode > 0 && sinceSupported && mainCursor != null) {
                    sinceSupported = false
                    val fallbackArgs = JSONObject().apply {
                        put("buffer", "main")
                        put("lines", 200)
                    }.toString()
                    mainRes = shizukuManager.executePrivilegedCommand(
                        DiagnosticCommandId.LOGCAT_SNAPSHOT,
                        fallbackArgs
                    )
                }

                // If Shizuku UserService binder failed/disconnected, gracefully degrade to own-process logs
                // rather than blocking another 4s on crash buffer or spamming failures.
                if (mainRes.exitCode == -10 || mainRes.exitCode == -11) {
                    return readOwnProcessLogs()
                }

                val crashArgs = JSONObject().apply {
                    put("lines", 100)
                    val cur = crashCursor
                    if (sinceSupported && cur != null) put("since", cur)
                }.toString()
                val crashRes = shizukuManager.executePrivilegedCommand(
                    DiagnosticCommandId.LOGCAT_CRASH_DUMP,
                    crashArgs
                )

                val lines = mutableListOf<Pair<String, String>>()
                if (mainRes.exitCode >= 0) {
                    var lastMainTs: String? = mainCursor
                    mainRes.output.lineSequence().forEach { line ->
                        lines.add("main" to line)
                        extractTimestampPrefix(line)?.let { lastMainTs = it }
                    }
                    mainCursor = lastMainTs
                }
                if (crashRes.exitCode >= 0) {
                    var lastCrashTs: String? = crashCursor
                    crashRes.output.lineSequence().forEach { line ->
                        lines.add("crash" to line)
                        extractTimestampPrefix(line)?.let { lastCrashTs = it }
                    }
                    crashCursor = lastCrashTs
                }
                if (lines.isEmpty() && mainRes.exitCode < 0) {
                    return Result.failure(IllegalStateException(mainRes.output))
                }
                Result.success(lines)
            } else {
                readOwnProcessLogs()
            }
        } catch (ce: CancellationException) {
            throw ce
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    private fun readOwnProcessLogs(): Result<List<Pair<String, String>>> {
        val pid = Process.myPid()
        val argv = buildList {
            add("logcat")
            add("-d")
            add("-v")
            add("threadtime")
            add("--pid=$pid")
            val cur = ownCursor
            if (sinceSupported && cur != null) {
                add("-T")
                add(cur)
            } else {
                add("-t")
                add("150")
            }
        }
        val proc = ProcessBuilder(argv).redirectErrorStream(true).start()
        val out = proc.inputStream.bufferedReader().use { it.readText() }
        val finished = proc.waitFor(4_000L, TimeUnit.MILLISECONDS)
        if (!finished) {
            proc.destroyForcibly()
            return Result.success(emptyList())
        }
        val exit = proc.exitValue()
        if (exit != 0 && sinceSupported && ownCursor != null) {
            sinceSupported = false
            ownCursor = null
            return readOwnProcessLogs()
        }
        var lastTs = ownCursor
        val list = out.lineSequence().map { line ->
            extractTimestampPrefix(line)?.let { lastTs = it }
            "own" to line
        }.toList()
        ownCursor = lastTs
        return Result.success(list)
    }

    private fun extractTimestampPrefix(line: String): String? {
        val m = LINE_TS_REGEX.find(line) ?: return null
        return m.groupValues[1].replace(Regex("""\s+"""), " ")
    }
}

/**
 * Coordinates bounded log collection, parsing, backpressure batching, and cancellation.
 */
class LogcatCollector(
    private val source: LogLineSource,
    private val ringBuffer: LogRingBuffer = LogRingBuffer(5000),
    private val pollIntervalMs: Long = 1000L
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val batchListeners = CopyOnWriteArraySet<(List<ParsedLogEntry>) -> Unit>()
    private val warningListeners = CopyOnWriteArraySet<(String) -> Unit>()

    @Volatile
    private var collectionJob: Job? = null

    fun addBatchListener(listener: (List<ParsedLogEntry>) -> Unit) {
        batchListeners.add(listener)
    }

    fun removeBatchListener(listener: (List<ParsedLogEntry>) -> Unit) {
        batchListeners.remove(listener)
    }

    fun addWarningListener(listener: (String) -> Unit) {
        warningListeners.add(listener)
    }

    fun start(useSystemBuffers: Boolean) {
        stop()
        (source as? ResettableLogLineSource)?.resetCursor()
        collectionJob = scope.launch {
            while (isActive) {
                val result = source.fetchRecentLines(useSystemBuffers)
                result.onSuccess { rawPairs ->
                    val parsed = LogParser.parseBatch(rawPairs)
                    val newlyAdded = ringBuffer.appendAll(parsed)
                    if (newlyAdded.isNotEmpty()) {
                        batchListeners.forEach { it(newlyAdded) }
                    }
                }.onFailure { err ->
                    warningListeners.forEach {
                        it("Log collection error: ${err.message ?: "unknown"}")
                    }
                }
                delay(pollIntervalMs)
            }
        }
    }

    fun isRunning(): Boolean = collectionJob?.isActive == true

    fun snapshot(): List<ParsedLogEntry> = ringBuffer.snapshot()

    fun clear() {
        ringBuffer.clear()
    }

    fun stop() {
        collectionJob?.cancel()
        collectionJob = null
    }
}
