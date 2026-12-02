package com.bugpassport.shizuku

import android.content.Context
import android.os.Process
import androidx.annotation.Keep
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import kotlin.system.exitProcess

/**
 * Shizuku UserService running in a separate privileged process (UID 2000 ADB or UID 0 Root).
 * Executes only commands approved by [DiagnosticCommandRegistry].
 */
@Keep
class PrivilegeDiagUserService : IPrivilegeDiagService.Stub {

    @Suppress("unused")
    private var context: Context? = null

    private val activeProcesses = ConcurrentHashMap<String, java.lang.Process>()

    @Keep
    constructor()

    @Keep
    constructor(context: Context?) {
        this.context = context
    }

    override fun getUid(): Int = Process.myUid()

    override fun executeCommand(
        commandId: String,
        argsJson: String,
        outputHolder: Array<String>
    ): Int {
        val validated = try {
            DiagnosticCommandRegistry.validateAndBuild(commandId, argsJson)
        } catch (se: SecurityException) {
            outputHolder[0] = "SECURITY_ERROR: ${se.message}"
            return -2
        } catch (iae: IllegalArgumentException) {
            outputHolder[0] = "ARGUMENT_ERROR: ${iae.message}"
            return -3
        }

        if (validated.spec.requiresRoot && Process.myUid() != 0) {
            outputHolder[0] = "PRIVILEGE_ERROR: Command ${validated.spec.id} requires root (UID 0)."
            return -4
        }

        val execKey = try {
            if (argsJson.isBlank()) commandId else JSONObject(argsJson).optString("executionKey", commandId)
        } catch (_: Exception) {
            commandId
        }

        var proc: java.lang.Process? = null
        return try {
            proc = ProcessBuilder(validated.argv)
                .redirectErrorStream(true)
                .start()
            activeProcesses[execKey] = proc

            val buffer = ByteArrayOutputStream()
            val chunk = ByteArray(4096)
            val stream = proc.inputStream
            val maxBytes = validated.spec.maxOutputBytes
            var truncated = false

            val readerThread = Thread {
                try {
                    while (!Thread.currentThread().isInterrupted) {
                        val read = stream.read(chunk)
                        if (read == -1) break
                        val remaining = maxBytes - buffer.size()
                        if (remaining <= 0) {
                            truncated = true
                            break
                        }
                        val toWrite = minOf(read, remaining)
                        buffer.write(chunk, 0, toWrite)
                        if (toWrite < read) {
                            truncated = true
                            break
                        }
                    }
                } catch (_: Exception) {
                    // Stream closed on destroy/timeout
                }
            }
            readerThread.start()

            val finished = proc.waitFor(validated.spec.maxTimeoutMs, TimeUnit.MILLISECONDS)
            if (!finished) {
                proc.destroyForcibly()
                readerThread.interrupt()
                outputHolder[0] = "TIMEOUT_ERROR: Command exceeded ${validated.spec.maxTimeoutMs}ms."
                return -5
            }
            readerThread.join(500)

            val output = buffer.toString(Charsets.UTF_8.name())
            outputHolder[0] = if (truncated) {
                "$output\n[OUTPUT TRUNCATED AT $maxBytes BYTES]"
            } else {
                output
            }
            proc.exitValue()
        } catch (e: Exception) {
            outputHolder[0] = "EXECUTION_ERROR: ${e.message ?: "unknown failure"}"
            -1
        } finally {
            activeProcesses.remove(execKey)
            proc?.destroy()
        }
    }

    override fun cancelActiveCommand(executionKey: String) {
        activeProcesses.remove(executionKey)?.destroyForcibly()
    }

    override fun destroy() {
        activeProcesses.values.forEach { it.destroyForcibly() }
        activeProcesses.clear()
        exitProcess(0)
    }
}
