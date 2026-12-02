package com.bugpassport.security

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

interface AesKeyProvider {
    fun getOrCreateKey(): SecretKey
}

class AndroidKeystoreAesKeyProvider(
    private val keyAlias: String = "bug_passport_local_aes_key"
) : AesKeyProvider {

    override fun getOrCreateKey(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        val existing = ks.getKey(keyAlias, null) as? SecretKey
        if (existing != null) return existing

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        val spec = KeyGenParameterSpec.Builder(
            keyAlias,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setRandomizedEncryptionRequired(true)
            .build()
        generator.init(spec)
        return generator.generateKey()
    }
}

/**
 * AES-256-GCM encryption helper backed by Android Keystore (or injectable key provider in JVM tests).
 * Prepends 12-byte random IV to ciphertext.
 */
class KeystoreCryptoHelper(
    private val keyProvider: AesKeyProvider = AndroidKeystoreAesKeyProvider(),
    private val useAndroidBase64: Boolean = true
) {
    companion object {
        private const val TRANSFORMATION = "AES/GCM/NoPadding"
        private const val IV_LENGTH_BYTES = 12
        private const val TAG_LENGTH_BITS = 128
    }

    fun encryptToBase64(plaintext: String): String {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        val key = keyProvider.getOrCreateKey()
        // Android Keystore (with setRandomizedEncryptionRequired(true)) generates the 12-byte GCM IV internally
        // and rejects caller-provided GCMParameterSpec IVs during ENCRYPT_MODE.
        cipher.init(Cipher.ENCRYPT_MODE, key)
        val iv = cipher.iv
        require(iv != null && iv.size == IV_LENGTH_BYTES) {
            "Unexpected GCM IV length: ${iv?.size ?: -1}"
        }
        val ciphertext = cipher.doFinal(plaintext.toByteArray(Charsets.UTF_8))
        val combined = ByteArray(iv.size + ciphertext.size)
        System.arraycopy(iv, 0, combined, 0, iv.size)
        System.arraycopy(ciphertext, 0, combined, iv.size, ciphertext.size)
        return encodeBase64(combined)
    }

    fun decryptFromBase64(encoded: String): String {
        val combined = decodeBase64(encoded)
        require(combined.size > IV_LENGTH_BYTES) { "Invalid encrypted payload" }
        val iv = combined.copyOfRange(0, IV_LENGTH_BYTES)
        val ciphertext = combined.copyOfRange(IV_LENGTH_BYTES, combined.size)
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, keyProvider.getOrCreateKey(), GCMParameterSpec(TAG_LENGTH_BITS, iv))
        val plainBytes = cipher.doFinal(ciphertext)
        return String(plainBytes, Charsets.UTF_8)
    }

    private fun encodeBase64(bytes: ByteArray): String {
        return if (useAndroidBase64) {
            Base64.encodeToString(bytes, Base64.NO_WRAP)
        } else {
            java.util.Base64.getEncoder().encodeToString(bytes)
        }
    }

    private fun decodeBase64(value: String): ByteArray {
        return if (useAndroidBase64) {
            Base64.decode(value, Base64.NO_WRAP)
        } else {
            java.util.Base64.getDecoder().decode(value)
        }
    }
}
