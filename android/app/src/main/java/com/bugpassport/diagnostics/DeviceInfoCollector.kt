package com.bugpassport.diagnostics

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import android.os.Environment
import android.os.StatFs
import com.bugpassport.BuildConfig
import org.json.JSONArray
import org.json.JSONObject

data class DeviceInfoSnapshot(
    val manufacturer: String,
    val brand: String,
    val model: String,
    val device: String,
    val androidVersion: String,
    val apiLevel: Int,
    val buildId: String,
    val buildFingerprint: String,
    val securityPatch: String,
    val abis: List<String>,
    val totalRamBytes: Long,
    val availableRamBytes: Long,
    val totalStorageBytes: Long,
    val availableStorageBytes: Long,
    val appVersionName: String,
    val appVersionCode: Int
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("manufacturer", manufacturer)
        put("brand", brand)
        put("model", model)
        put("device", device)
        put("androidVersion", androidVersion)
        put("apiLevel", apiLevel)
        put("buildId", buildId)
        put("buildFingerprint", buildFingerprint)
        put("securityPatch", securityPatch)
        put("abis", JSONArray(abis))
        put("totalRamBytes", totalRamBytes)
        put("availableRamBytes", availableRamBytes)
        put("totalStorageBytes", totalStorageBytes)
        put("availableStorageBytes", availableStorageBytes)
        put("appVersionName", appVersionName)
        put("appVersionCode", appVersionCode)
    }
}

class DeviceInfoCollector(private val context: Context) {

    fun collect(): DeviceInfoSnapshot {
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
        val memInfo = ActivityManager.MemoryInfo()
        am?.getMemoryInfo(memInfo)

        val statFs = StatFs(Environment.getDataDirectory().path)
        val totalStorage = statFs.blockCountLong * statFs.blockSizeLong
        val availStorage = statFs.availableBlocksLong * statFs.blockSizeLong

        val securityPatch = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            Build.VERSION.SECURITY_PATCH ?: "Unknown"
        } else {
            "Unavailable"
        }

        return DeviceInfoSnapshot(
            manufacturer = Build.MANUFACTURER ?: "Unknown",
            brand = Build.BRAND ?: "Unknown",
            model = Build.MODEL ?: "Unknown",
            device = Build.DEVICE ?: "Unknown",
            androidVersion = Build.VERSION.RELEASE ?: "Unknown",
            apiLevel = Build.VERSION.SDK_INT,
            buildId = Build.ID ?: "Unknown",
            buildFingerprint = Build.FINGERPRINT ?: "Unknown",
            securityPatch = securityPatch,
            abis = Build.SUPPORTED_ABIS?.toList() ?: emptyList(),
            totalRamBytes = memInfo.totalMem,
            availableRamBytes = memInfo.availMem,
            totalStorageBytes = totalStorage,
            availableStorageBytes = availStorage,
            appVersionName = BuildConfig.VERSION_NAME,
            appVersionCode = BuildConfig.VERSION_CODE
        )
    }
}
