package com.bugpassport.shizuku

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class DiagnosticCommandRegistryTest {

    @Test
    fun `rejects unknown arbitrary commands`() {
        var threw = false
        try {
            DiagnosticCommandRegistry.validateAndBuild("RM_RF_SLASH", "{}")
        } catch (e: SecurityException) {
            threw = true
        }
        assertTrue("Unknown commands must throw SecurityException", threw)
    }

    @Test
    fun `rejects shell metacharacters in package name`() {
        var threw = false
        try {
            DiagnosticCommandRegistry.validateAndBuild(
                DiagnosticCommandId.DUMPSYS_ACTIVITY_PROCESSES.name,
                """{"packageName":"com.example.app; id"}"""
            )
        } catch (e: IllegalArgumentException) {
            threw = true
        }
        assertTrue("Shell metacharacters in packageName must be rejected", threw)
    }

    @Test
    fun `rejects unsupported logcat buffer`() {
        var threw = false
        try {
            DiagnosticCommandRegistry.validateAndBuild(
                DiagnosticCommandId.LOGCAT_SNAPSHOT.name,
                """{"buffer":"radio;cat /etc/passwd"}"""
            )
        } catch (e: IllegalArgumentException) {
            threw = true
        }
        assertTrue("Disallowed logcat buffer must be rejected", threw)
    }

    @Test
    fun `builds safe argv and clamps line limit`() {
        val validated = DiagnosticCommandRegistry.validateAndBuild(
            DiagnosticCommandId.LOGCAT_SNAPSHOT.name,
            """{"buffer":"main","lines":999999,"pid":4321}"""
        )
        assertEquals(
            listOf("logcat", "-d", "-v", "threadtime", "-b", "main", "-t", "2000", "--pid=4321"),
            validated.argv
        )
    }
}
