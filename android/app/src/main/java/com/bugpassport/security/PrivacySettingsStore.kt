package com.bugpassport.security

import android.content.Context
import org.json.JSONObject

data class RetentionSettingsRecord(
    val autoRetentionDays: Int? = 30,
    val keepExportCopies: Boolean = false,
    val persistBoundedLogs: Boolean = true
) {
    fun toJson(): JSONObject = JSONObject().apply {
        if (autoRetentionDays != null) put("autoRetentionDays", autoRetentionDays)
        else put("autoRetentionDays", JSONObject.NULL)
        put("keepExportCopies", keepExportCopies)
        put("persistBoundedLogs", persistBoundedLogs)
    }

    companion object {
        fun fromJson(jsonStr: String): RetentionSettingsRecord {
            if (jsonStr.isBlank()) return RetentionSettingsRecord()
            val obj = JSONObject(jsonStr)
            val days = if (obj.isNull("autoRetentionDays")) null else obj.optInt("autoRetentionDays", 30)
            return RetentionSettingsRecord(
                autoRetentionDays = days,
                keepExportCopies = obj.optBoolean("keepExportCopies", false),
                persistBoundedLogs = obj.optBoolean("persistBoundedLogs", true)
            )
        }
    }
}

class PrivacySettingsStore(
    context: Context,
    private val crypto: KeystoreCryptoHelper = KeystoreCryptoHelper()
) {
    private val prefs = context.getSharedPreferences("bug_passport_privacy", Context.MODE_PRIVATE)

    fun loadRedactionConfig(): RedactionConfig {
        val encrypted = prefs.getString("redaction_config_enc", null) ?: return RedactionConfig()
        return try {
            RedactionConfig.fromJson(crypto.decryptFromBase64(encrypted))
        } catch (_: Exception) {
            RedactionConfig()
        }
    }

    fun saveRedactionConfig(config: RedactionConfig) {
        val encrypted = crypto.encryptToBase64(config.toJson().toString())
        prefs.edit().putString("redaction_config_enc", encrypted).apply()
    }

    fun loadRetentionSettings(): RetentionSettingsRecord {
        val raw = prefs.getString("retention_settings", null) ?: return RetentionSettingsRecord()
        return try {
            RetentionSettingsRecord.fromJson(raw)
        } catch (_: Exception) {
            RetentionSettingsRecord()
        }
    }

    fun saveRetentionSettings(settings: RetentionSettingsRecord) {
        prefs.edit().putString("retention_settings", settings.toJson().toString()).apply()
    }

    fun loadOnboardingCompleted(): Boolean =
        prefs.getBoolean("onboarding_completed", false)

    fun saveOnboardingCompleted(completed: Boolean) {
        prefs.edit().putBoolean("onboarding_completed", completed).apply()
    }

    fun loadThemeMode(): String {
        val raw = prefs.getString("theme_mode", "dark")
        return if (raw == "light" || raw == "dark") raw else "dark"
    }

    fun saveThemeMode(mode: String) {
        val normalized = if (mode == "light") "light" else "dark"
        prefs.edit().putString("theme_mode", normalized).apply()
    }
}
