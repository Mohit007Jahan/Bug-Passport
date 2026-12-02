package com.bugpassport.security

import org.json.JSONArray
import org.json.JSONObject

enum class RedactionCategory {
    EMAIL,
    PHONE,
    IP_ADDRESS,
    AUTH_TOKEN,
    API_KEY,
    PASSWORD,
    SESSION_ID,
    PERSONAL_PATH
}

data class RedactionConfig(
    val enabledCategories: Map<RedactionCategory, Boolean> = RedactionCategory.values().associateWith { true },
    val customTerms: List<String> = emptyList()
) {
    fun isEnabled(category: RedactionCategory): Boolean = enabledCategories[category] ?: true

    fun toJson(): JSONObject = JSONObject().apply {
        val cats = JSONObject()
        RedactionCategory.values().forEach { cat ->
            cats.put(cat.name, isEnabled(cat))
        }
        put("enabledCategories", cats)
        put("customTerms", JSONArray(customTerms))
    }

    companion object {
        fun fromJson(jsonStr: String): RedactionConfig {
            if (jsonStr.isBlank()) return RedactionConfig()
            val obj = JSONObject(jsonStr)
            val catsObj = obj.optJSONObject("enabledCategories") ?: JSONObject()
            val map = RedactionCategory.values().associateWith { cat ->
                if (catsObj.has(cat.name)) catsObj.optBoolean(cat.name, true) else true
            }
            val termsArr = obj.optJSONArray("customTerms") ?: JSONArray()
            val terms = (0 until termsArr.length()).mapNotNull { i ->
                termsArr.optString(i).takeIf { it.isNotBlank() }
            }
            return RedactionConfig(enabledCategories = map, customTerms = terms)
        }
    }
}

data class RedactionFindingRecord(
    val id: String,
    val category: String,
    val previewMasked: String,
    val originalLength: Int,
    val location: String,
    val applied: Boolean = true
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("category", category)
        put("previewMasked", previewMasked)
        put("originalLength", originalLength)
        put("location", location)
        put("applied", applied)
    }
}

data class RedactionResult(
    val redactedText: String,
    val findings: List<RedactionFindingRecord>,
    val totalReplacements: Int
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("redactedText", redactedText)
        val arr = JSONArray()
        findings.forEach { arr.put(it.toJson()) }
        put("findings", arr)
        put("totalReplacements", totalReplacements)
    }
}

/**
 * Conservative, deterministic privacy redaction engine.
 * Never logs matched plaintext secrets and never claims 100% anonymization.
 */
object RedactionEngine {

    private val AUTH_HEADER_REGEX = Regex(
        """(?i)(Authorization\s*:\s*(?:Bearer|Basic|Token)\s+)[A-Za-z0-9\-._~+/]+=*"""
    )
    private val BEARER_REGEX = Regex("""(?i)\bBearer\s+[A-Za-z0-9\-._~+/]+=*""")
    private val JWT_REGEX = Regex("""\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b""")

    private val API_KEY_PREFIX_REGEX = Regex("""\b(AIza[0-9A-Za-z\-_]{30,}|sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,})\b""")
    private val API_KEY_KV_REGEX = Regex("""(?i)\b(api[_-]?key|x-api-key|client_secret|access_token)\s*([=:])\s*([^\s,&;\"']+)""")

    private val PASSWORD_KV_REGEX = Regex("""(?i)\b(password|passwd|pwd)\s*([=:])\s*([^\s,&;\"']+)""")

    private val SESSION_KV_REGEX = Regex("""(?i)\b(JSESSIONID|PHPSESSID|session_id|sessionId)\s*([=:])\s*([A-Za-z0-9._-]{6,})""")
    private val COOKIE_HEADER_REGEX = Regex("""(?i)\bCookie\s*:\s*[^\r\n]+""")

    private val EMAIL_REGEX = Regex("""\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b""")
    private val PHONE_REGEX = Regex("""(?<!\d)(?:\+\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?!\d)""")
    private val IPV4_REGEX = Regex("""\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b""")
    private val PERSONAL_PATH_REGEX = Regex(
        """(/(?:Users|home)/[^/\s]+|/storage/emulated/\d+/[^/\s]+|(?i)\busername\s*[=:]\s*[^\s,&;]+)"""
    )

    fun redact(
        input: String,
        config: RedactionConfig = RedactionConfig(),
        location: String = "Report"
    ): RedactionResult {
        if (input.isEmpty()) {
            return RedactionResult(input, emptyList(), 0)
        }

        val findings = mutableListOf<RedactionFindingRecord>()
        var text = input

        fun record(category: String, matched: String) {
            val idx = findings.size + 1
            findings.add(
                RedactionFindingRecord(
                    id = "red_$idx",
                    category = category,
                    previewMasked = maskPreview(matched),
                    originalLength = matched.length,
                    location = location,
                    applied = true
                )
            )
        }

        if (config.isEnabled(RedactionCategory.AUTH_TOKEN)) {
            text = AUTH_HEADER_REGEX.replace(text) { m ->
                record(RedactionCategory.AUTH_TOKEN.name, m.value)
                "${m.groupValues[1]}[REDACTED_TOKEN]"
            }
            text = BEARER_REGEX.replace(text) { m ->
                record(RedactionCategory.AUTH_TOKEN.name, m.value)
                "Bearer [REDACTED_TOKEN]"
            }
            text = JWT_REGEX.replace(text) { m ->
                record(RedactionCategory.AUTH_TOKEN.name, m.value)
                "[REDACTED_JWT]"
            }
        }

        if (config.isEnabled(RedactionCategory.API_KEY)) {
            text = API_KEY_PREFIX_REGEX.replace(text) { m ->
                record(RedactionCategory.API_KEY.name, m.value)
                "[REDACTED_API_KEY]"
            }
            text = API_KEY_KV_REGEX.replace(text) { m ->
                record(RedactionCategory.API_KEY.name, m.groupValues[3])
                "${m.groupValues[1]}${m.groupValues[2]}[REDACTED_API_KEY]"
            }
        }

        if (config.isEnabled(RedactionCategory.PASSWORD)) {
            text = PASSWORD_KV_REGEX.replace(text) { m ->
                record(RedactionCategory.PASSWORD.name, m.groupValues[3])
                "${m.groupValues[1]}${m.groupValues[2]}[REDACTED_PASSWORD]"
            }
        }

        if (config.isEnabled(RedactionCategory.SESSION_ID)) {
            text = COOKIE_HEADER_REGEX.replace(text) { m ->
                record(RedactionCategory.SESSION_ID.name, m.value)
                "Cookie: [REDACTED_SESSION]"
            }
            text = SESSION_KV_REGEX.replace(text) { m ->
                record(RedactionCategory.SESSION_ID.name, m.groupValues[3])
                "${m.groupValues[1]}${m.groupValues[2]}[REDACTED_SESSION]"
            }
        }

        if (config.isEnabled(RedactionCategory.EMAIL)) {
            text = EMAIL_REGEX.replace(text) { m ->
                record(RedactionCategory.EMAIL.name, m.value)
                "[REDACTED_EMAIL]"
            }
        }

        if (config.isEnabled(RedactionCategory.PHONE)) {
            text = PHONE_REGEX.replace(text) { m ->
                record(RedactionCategory.PHONE.name, m.value)
                "[REDACTED_PHONE]"
            }
        }

        if (config.isEnabled(RedactionCategory.IP_ADDRESS)) {
            text = IPV4_REGEX.replace(text) { m ->
                if (m.value == "127.0.0.1" || m.value == "0.0.0.0") {
                    m.value
                } else {
                    record(RedactionCategory.IP_ADDRESS.name, m.value)
                    "[REDACTED_IP]"
                }
            }
        }

        if (config.isEnabled(RedactionCategory.PERSONAL_PATH)) {
            text = PERSONAL_PATH_REGEX.replace(text) { m ->
                record(RedactionCategory.PERSONAL_PATH.name, m.value)
                "[REDACTED_PATH]"
            }
        }

        for (term in config.customTerms) {
            val trimmed = term.trim()
            if (trimmed.isNotEmpty() && text.contains(trimmed)) {
                var count = 0
                var searchFrom = 0
                while (true) {
                    val found = text.indexOf(trimmed, searchFrom)
                    if (found < 0) break
                    count += 1
                    searchFrom = found + trimmed.length
                }
                repeat(count) {
                    record("CUSTOM_TERM", trimmed)
                }
                text = text.replace(trimmed, "[REDACTED_CUSTOM]")
            }
        }

        return RedactionResult(
            redactedText = text,
            findings = findings,
            totalReplacements = findings.size
        )
    }

    private fun maskPreview(secret: String): String {
        if (secret.length <= 4) return "****"
        return "${secret.take(2)}***${secret.takeLast(2)}"
    }
}
