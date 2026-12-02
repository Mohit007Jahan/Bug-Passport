package com.bugpassport.diagnostics

import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject

data class InstalledPackageInfo(
    val packageName: String,
    val appName: String,
    val versionName: String,
    val versionCode: Long,
    val isSystemApp: Boolean,
    val uid: Int
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("packageName", packageName)
        put("appName", appName)
        put("versionName", versionName)
        put("versionCode", versionCode)
        put("isSystemApp", isSystemApp)
        put("uid", uid)
    }
}

class PackageInspector(private val context: Context) {

    companion object {
        private const val CACHE_TTL_MS = 60_000L
    }

    private data class CacheEntry(val items: List<InstalledPackageInfo>, val fetchedAtMs: Long)

    private val lock = Any()
    private var userOnlyCache: CacheEntry? = null
    private var allPackagesCache: CacheEntry? = null

    @Suppress("DEPRECATION")
    fun listInstalledPackages(includeSystem: Boolean): List<InstalledPackageInfo> {
        val now = System.currentTimeMillis()
        synchronized(lock) {
            val cached = if (includeSystem) allPackagesCache else userOnlyCache
            if (cached != null && now - cached.fetchedAtMs < CACHE_TTL_MS) {
                return cached.items
            }
        }

        val pm = context.packageManager
        val packages = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.getInstalledPackages(PackageManager.PackageInfoFlags.of(0))
        } else {
            pm.getInstalledPackages(0)
        }

        val resolved = packages.mapNotNull { pkgInfo ->
            val appInfo = pkgInfo.applicationInfo ?: return@mapNotNull null
            val isSystem = (appInfo.flags and ApplicationInfo.FLAG_SYSTEM) != 0
            if (!includeSystem && isSystem) return@mapNotNull null

            val pkgName = pkgInfo.packageName
            val label = when {
                appInfo.nonLocalizedLabel != null -> appInfo.nonLocalizedLabel.toString()
                appInfo.labelRes == 0 -> pkgName
                // Skip loading APK resource tables for Android RRO overlay packages
                isSystem && (pkgName.contains("overlay") || pkgName.contains(".rro")) -> pkgName
                else -> try {
                    pm.getApplicationLabel(appInfo).toString()
                } catch (_: Exception) {
                    pkgName
                }
            }

            val vCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                pkgInfo.longVersionCode
            } else {
                pkgInfo.versionCode.toLong()
            }

            InstalledPackageInfo(
                packageName = pkgName,
                appName = label,
                versionName = pkgInfo.versionName ?: "0.0",
                versionCode = vCode,
                isSystemApp = isSystem,
                uid = appInfo.uid
            )
        }.sortedBy { it.appName.lowercase() }

        synchronized(lock) {
            val entry = CacheEntry(resolved, System.currentTimeMillis())
            if (includeSystem) {
                allPackagesCache = entry
            } else {
                userOnlyCache = entry
            }
        }
        return resolved
    }

    fun toJsonArray(includeSystem: Boolean): JSONArray {
        val arr = JSONArray()
        listInstalledPackages(includeSystem).forEach { arr.put(it.toJson()) }
        return arr
    }
}
