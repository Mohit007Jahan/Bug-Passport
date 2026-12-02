package com.bugpassport.security

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey

class RedactionEngineTest {

    @Test
    fun `redacts tokens, emails, IPs, passwords, paths, and custom terms`() {
        val raw = """
            Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3OCJ9.signature123
            email=alice.dev@example.com phone=+1 415-555-0199 ip=192.168.10.42
            api_key=AIzaSyDummyKeyValue1234567890123456789 password=MySecretPass!
            JSESSIONID=ABCDEF123456 path=/Users/alice/workspace/secret.txt
            customToken=InternalCodenameOmega
        """.trimIndent()

        val config = RedactionConfig(customTerms = listOf("InternalCodenameOmega"))
        val res = RedactionEngine.redact(raw, config)

        assertFalse(res.redactedText.contains("alice.dev@example.com"))
        assertFalse(res.redactedText.contains("192.168.10.42"))
        assertFalse(res.redactedText.contains("MySecretPass!"))
        assertFalse(res.redactedText.contains("AIzaSyDummyKeyValue"))
        assertFalse(res.redactedText.contains("ABCDEF123456"))
        assertFalse(res.redactedText.contains("/Users/alice"))
        assertFalse(res.redactedText.contains("InternalCodenameOmega"))
        assertTrue(res.totalReplacements >= 7)

        // Ensure findings never store raw full secrets
        res.findings.forEach { finding ->
            assertFalse(finding.previewMasked.contains("MySecretPass!"))
            assertFalse(finding.previewMasked.contains("alice.dev@example.com"))
        }
    }

    @Test
    fun `respects disabled redaction categories`() {
        val raw = "user=bob@example.com ip=10.0.0.5"
        val config = RedactionConfig(
            enabledCategories = RedactionCategory.values().associateWith { it != RedactionCategory.IP_ADDRESS }
        )
        val res = RedactionEngine.redact(raw, config)
        assertFalse(res.redactedText.contains("bob@example.com"))
        assertTrue(res.redactedText.contains("10.0.0.5"))
    }

    @Test
    fun `aes gcm crypto helper roundtrips plaintext cleanly`() {
        val keyGen = KeyGenerator.getInstance("AES").apply { init(256) }
        val secret: SecretKey = keyGen.generateKey()
        val helper = KeystoreCryptoHelper(
            keyProvider = object : AesKeyProvider {
                override fun getOrCreateKey(): SecretKey = secret
            },
            useAndroidBase64 = false
        )

        val encrypted = helper.encryptToBase64("sensitive-redaction-term")
        assertFalse(encrypted.contains("sensitive-redaction-term"))
        assertEquals("sensitive-redaction-term", helper.decryptFromBase64(encrypted))
    }
}
