package com.bugpassport.diagnostics

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import com.bugpassport.shizuku.PrivilegeLevel
import com.bugpassport.shizuku.ShizukuConnectionState
import com.bugpassport.shizuku.ShizukuStatusSnapshot
import org.json.JSONArray
import org.json.JSONObject

enum class CapabilityAvailability {
    AVAILABLE,
    RESTRICTED,
    UNAVAILABLE
}

data class CapabilityItem(
    val id: String,
    val name: String,
    val description: String,
    val availability: CapabilityAvailability,
    val requiresShizuku: Boolean,
    val requiresRoot: Boolean,
    val reason: String
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("name", name)
        put("description", description)
        put("availability", availability.name)
        put("requiresShizuku", requiresShizuku)
        put("requiresRoot", requiresRoot)
        put("reason", reason)
    }
}

class CapabilityChecker(private val context: Context? = null) {

    fun evaluate(
        shizuku: ShizukuStatusSnapshot,
        hasReadLogsPermission: Boolean = checkReadLogsPermission(),
        hasQueryAllPackages: Boolean = checkQueryAllPackagesPermission()
    ): List<CapabilityItem> {
        val shizukuAuthorized = shizuku.connectionState == ShizukuConnectionState.AUTHORIZED
        val isRoot = shizukuAuthorized && shizuku.privilegeLevel == PrivilegeLevel.ROOT

        val systemLogAvailable = shizukuAuthorized || hasReadLogsPermission
        val systemLogReason = when {
            shizukuAuthorized -> "Available via Shizuku UserService (${shizuku.privilegeLevel.name})."
            hasReadLogsPermission -> "Available via granted android.permission.READ_LOGS."
            else -> "Unavailable: READ_LOGS is privileged and Shizuku is ${shizuku.connectionState.name}."
        }

        val crashAvailability = if (shizukuAuthorized || hasReadLogsPermission) {
            CapabilityAvailability.AVAILABLE
        } else {
            CapabilityAvailability.RESTRICTED
        }

        return listOf(
            CapabilityItem(
                id = "DEVICE_INFO",
                name = "Basic Device & OS Telemetry",
                description = "Hardware model, API level, build ID, RAM, and storage metrics.",
                availability = CapabilityAvailability.AVAILABLE,
                requiresShizuku = false,
                requiresRoot = false,
                reason = "Standard Android Build and ActivityManager APIs."
            ),
            CapabilityItem(
                id = "OWN_APP_LOGS",
                name = "Own Application Logcat",
                description = "Read logcat entries emitted by Bug Passport's own process.",
                availability = CapabilityAvailability.AVAILABLE,
                requiresShizuku = false,
                requiresRoot = false,
                reason = "Permitted inside standard Android app UID sandbox."
            ),
            CapabilityItem(
                id = "PACKAGE_INVENTORY",
                name = "Installed Package Inventory",
                description = "Enumerate installed applications to target investigations.",
                availability = if (hasQueryAllPackages || shizukuAuthorized) {
                    CapabilityAvailability.AVAILABLE
                } else {
                    CapabilityAvailability.RESTRICTED
                },
                requiresShizuku = false,
                requiresRoot = false,
                reason = if (hasQueryAllPackages) {
                    "QUERY_ALL_PACKAGES declared in diagnostic manifest."
                } else {
                    "Restricted by Android 11+ package visibility rules."
                }
            ),
            CapabilityItem(
                id = "SYSTEM_LOGCAT",
                name = "System-Wide Logcat Buffers",
                description = "Collect main, system, events, and crash buffers across processes.",
                availability = if (systemLogAvailable) CapabilityAvailability.AVAILABLE else CapabilityAvailability.UNAVAILABLE,
                requiresShizuku = true,
                requiresRoot = false,
                reason = systemLogReason
            ),
            CapabilityItem(
                id = "APP_CRASH_EVIDENCE",
                name = "System Crash & ANR Evidence",
                description = "Inspect crash buffer and DropBoxManager crash/ANR entries.",
                availability = crashAvailability,
                requiresShizuku = true,
                requiresRoot = false,
                reason = if (shizukuAuthorized) {
                    "Accessible via Shizuku shell/root UserService."
                } else {
                    "Restricted: only Bug Passport own-process exceptions are observable without Shizuku."
                }
            ),
            CapabilityItem(
                id = "PROCESS_INSPECTION",
                name = "System Process Inspection",
                description = "Inspect running app processes via dumpsys activity processes.",
                availability = if (shizukuAuthorized) CapabilityAvailability.AVAILABLE else CapabilityAvailability.UNAVAILABLE,
                requiresShizuku = true,
                requiresRoot = false,
                reason = if (shizukuAuthorized) {
                    "Accessible via Shizuku UserService."
                } else {
                    "Unavailable: Android sandbox hides other apps' processes from standard apps."
                }
            ),
            CapabilityItem(
                id = "KERNEL_DMESG",
                name = "Kernel Ring Buffer (dmesg)",
                description = "Low-level kernel & SELinux audit log messages.",
                availability = if (isRoot) CapabilityAvailability.AVAILABLE else CapabilityAvailability.UNAVAILABLE,
                requiresShizuku = true,
                requiresRoot = true,
                reason = if (isRoot) {
                    "Available: Shizuku running with Root privileges (UID 0)."
                } else {
                    "Unavailable without root (blocked by kernel dmesg_restrict / SELinux)."
                }
            )
        )
    }

    fun evaluateToJsonArray(shizuku: ShizukuStatusSnapshot): JSONArray {
        val array = JSONArray()
        evaluate(shizuku).forEach { array.put(it.toJson()) }
        return array
    }

    private fun checkReadLogsPermission(): Boolean {
        val ctx = context ?: return false
        return ctx.checkSelfPermission(Manifest.permission.READ_LOGS) == PackageManager.PERMISSION_GRANTED
    }

    private fun checkQueryAllPackagesPermission(): Boolean {
        val ctx = context ?: return false
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return true
        return ctx.checkSelfPermission(Manifest.permission.QUERY_ALL_PACKAGES) == PackageManager.PERMISSION_GRANTED
    }
}
