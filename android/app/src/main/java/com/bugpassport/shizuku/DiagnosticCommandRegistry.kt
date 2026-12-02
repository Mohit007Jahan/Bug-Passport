package com.bugpassport.shizuku

import org.json.JSONObject

enum class DiagnosticCommandId {
    LOGCAT_SNAPSHOT,
    LOGCAT_CRASH_DUMP,
    DUMPSYS_DROPBOX_PRINT,
    DUMPSYS_ACTIVITY_PROCESSES,
    GETPROP_DIAGNOSTIC,
    DMESG_TAIL
}

data class DiagnosticCommandSpec(
    val id: DiagnosticCommandId,
    val description: String,
    val requiresShizuku: Boolean,
    val requiresRoot: Boolean,
    val maxTimeoutMs: Long,
    val maxOutputBytes: Int,
    val cancellable: Boolean = true
)

data class ValidatedCommand(
    val spec: DiagnosticCommandSpec,
    val argv: List<String>
)

/**
 * Strict allowlist registry for privileged diagnostic commands.
 * Never accepts arbitrary shell strings or invokes a shell interpreter.
 */
object DiagnosticCommandRegistry {

    private val PACKAGE_REGEX = Regex("^[a-zA-Z0-9_]+(\\.[a-zA-Z0-9_]+)+$")
    private val LOGCAT_SINCE_REGEX = Regex("""^\d{2}-\d{2}\s\d{2}:\d{2}:\d{2}\.\d{3}$""")
    private val ALLOWED_BUFFERS = setOf("main", "system", "crash", "events")
    private val ALLOWED_DROPBOX_TAGS = setOf(
        "data_app_crash",
        "data_app_anr",
        "system_app_crash",
        "system_app_anr",
        "SYSTEM_TOMBSTONE"
    )

    // Keep AIDL String[] payloads strictly below Android's 1 MB Binder transaction limit
    // (192 KB UTF-8 stays safely < ~390 KB UTF-16 even when mixed with other IPC calls).
    private const val BINDER_SAFE_MAX_BYTES = 192 * 1024

    val specs: Map<DiagnosticCommandId, DiagnosticCommandSpec> = mapOf(
        DiagnosticCommandId.LOGCAT_SNAPSHOT to DiagnosticCommandSpec(
            id = DiagnosticCommandId.LOGCAT_SNAPSHOT,
            description = "Read bounded recent entries from standard logcat buffers",
            requiresShizuku = true,
            requiresRoot = false,
            maxTimeoutMs = 8_000L,
            maxOutputBytes = BINDER_SAFE_MAX_BYTES
        ),
        DiagnosticCommandId.LOGCAT_CRASH_DUMP to DiagnosticCommandSpec(
            id = DiagnosticCommandId.LOGCAT_CRASH_DUMP,
            description = "Read bounded entries from the Android crash logcat buffer",
            requiresShizuku = true,
            requiresRoot = false,
            maxTimeoutMs = 6_000L,
            maxOutputBytes = BINDER_SAFE_MAX_BYTES
        ),
        DiagnosticCommandId.DUMPSYS_DROPBOX_PRINT to DiagnosticCommandSpec(
            id = DiagnosticCommandId.DUMPSYS_DROPBOX_PRINT,
            description = "Inspect recent crash/ANR records in DropBoxManager",
            requiresShizuku = true,
            requiresRoot = false,
            maxTimeoutMs = 8_000L,
            maxOutputBytes = BINDER_SAFE_MAX_BYTES
        ),
        DiagnosticCommandId.DUMPSYS_ACTIVITY_PROCESSES to DiagnosticCommandSpec(
            id = DiagnosticCommandId.DUMPSYS_ACTIVITY_PROCESSES,
            description = "Read running application process summary",
            requiresShizuku = true,
            requiresRoot = false,
            maxTimeoutMs = 6_000L,
            maxOutputBytes = BINDER_SAFE_MAX_BYTES
        ),
        DiagnosticCommandId.GETPROP_DIAGNOSTIC to DiagnosticCommandSpec(
            id = DiagnosticCommandId.GETPROP_DIAGNOSTIC,
            description = "Read non-sensitive build/ro system properties",
            requiresShizuku = false,
            requiresRoot = false,
            maxTimeoutMs = 3_000L,
            maxOutputBytes = 128 * 1024
        ),
        DiagnosticCommandId.DMESG_TAIL to DiagnosticCommandSpec(
            id = DiagnosticCommandId.DMESG_TAIL,
            description = "Read kernel ring buffer (requires root UID 0)",
            requiresShizuku = true,
            requiresRoot = true,
            maxTimeoutMs = 5_000L,
            maxOutputBytes = BINDER_SAFE_MAX_BYTES
        )
    )

    fun validateAndBuild(commandIdStr: String, argsJson: String): ValidatedCommand {
        val id = try {
            DiagnosticCommandId.valueOf(commandIdStr)
        } catch (_: IllegalArgumentException) {
            throw SecurityException("Rejected unknown diagnostic command: $commandIdStr")
        }

        val spec = specs[id]
            ?: throw SecurityException("Command not registered: $commandIdStr")

        val args = if (argsJson.isBlank()) JSONObject() else JSONObject(argsJson)

        val argv = when (id) {
            DiagnosticCommandId.LOGCAT_SNAPSHOT -> {
                val buffer = args.optString("buffer", "main")
                require(buffer in ALLOWED_BUFFERS) { "Invalid logcat buffer: $buffer" }
                val lines = args.optInt("lines", 300).coerceIn(1, 2000)
                val pid = args.optInt("pid", -1)
                val since = args.optString("since", "").trim()
                if (since.isNotEmpty()) {
                    require(LOGCAT_SINCE_REGEX.matches(since)) { "Invalid logcat timestamp cursor: $since" }
                }
                buildList {
                    add("logcat")
                    add("-d")
                    add("-v")
                    add("threadtime")
                    add("-b")
                    add(buffer)
                    if (since.isNotEmpty()) {
                        add("-T")
                        add(since)
                    } else {
                        add("-t")
                        add(lines.toString())
                    }
                    if (pid > 0) {
                        add("--pid=$pid")
                    }
                }
            }

            DiagnosticCommandId.LOGCAT_CRASH_DUMP -> {
                val lines = args.optInt("lines", 200).coerceIn(1, 1000)
                val since = args.optString("since", "").trim()
                if (since.isNotEmpty()) {
                    require(LOGCAT_SINCE_REGEX.matches(since)) { "Invalid logcat timestamp cursor: $since" }
                }
                buildList {
                    add("logcat")
                    add("-d")
                    add("-v")
                    add("threadtime")
                    add("-b")
                    add("crash")
                    if (since.isNotEmpty()) {
                        add("-T")
                        add(since)
                    } else {
                        add("-t")
                        add(lines.toString())
                    }
                }
            }

            DiagnosticCommandId.DUMPSYS_DROPBOX_PRINT -> {
                val tag = args.optString("tag", "data_app_crash")
                require(tag in ALLOWED_DROPBOX_TAGS) { "Invalid dropbox tag: $tag" }
                listOf("dumpsys", "dropbox", "--print", tag)
            }

            DiagnosticCommandId.DUMPSYS_ACTIVITY_PROCESSES -> {
                val pkg = args.optString("packageName", "")
                if (pkg.isNotEmpty()) {
                    require(PACKAGE_REGEX.matches(pkg)) { "Invalid package name: $pkg" }
                    listOf("dumpsys", "activity", "processes", pkg)
                } else {
                    listOf("dumpsys", "activity", "processes")
                }
            }

            DiagnosticCommandId.GETPROP_DIAGNOSTIC -> {
                listOf("getprop", "ro.build.fingerprint")
            }

            DiagnosticCommandId.DMESG_TAIL -> {
                listOf("dmesg")
            }
        }

        return ValidatedCommand(spec = spec, argv = argv)
    }
}
