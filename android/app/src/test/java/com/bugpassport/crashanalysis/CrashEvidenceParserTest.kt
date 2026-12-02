package com.bugpassport.crashanalysis

import com.bugpassport.logcollector.LogParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class CrashEvidenceParserTest {

    @Test
    fun `detects confirmed Kotlin exception and extracts package`() {
        val lines = listOf(
            "11-30 12:00:00.100 500 500 I TestTag: user tapped save",
            "11-30 12:00:01.000 900 900 E AndroidRuntime: FATAL EXCEPTION: main",
            "11-30 12:00:01.001 900 900 E AndroidRuntime: Process: com.example.notes, PID: 900",
            "11-30 12:00:01.002 900 900 E AndroidRuntime: java.lang.IllegalStateException: closed",
            "11-30 12:00:01.003 900 900 E AndroidRuntime:   at com.example.notes.Editor.save(Editor.kt:42)"
        ).mapNotNull { LogParser.parseLine(it, "crash", 2026) }

        val crashes = CrashEvidenceParser.analyze("INV-1", lines, shizukuAuthorized = true)
        assertEquals(1, crashes.size)
        val crash = crashes.first()
        assertEquals(CrashCategory.KOTLIN_EXCEPTION, crash.category)
        assertEquals(EvidenceConfidence.CONFIRMED, crash.confidence)
        assertEquals("com.example.notes", crash.packageName)
        assertTrue(crash.stackTrace.contains("Editor.kt:42"))
    }

    @Test
    fun `marks process termination without stack trace as POSSIBLE`() {
        val lines = listOf(
            "11-30 12:05:00.000 1000 1010 I ActivityManager: Process com.example.sync (pid 4412) has died: fg TOP"
        ).mapNotNull { LogParser.parseLine(it, "system", 2026) }

        val crashes = CrashEvidenceParser.analyze("INV-2", lines, shizukuAuthorized = false)
        assertEquals(1, crashes.size)
        assertEquals(CrashCategory.PROCESS_TERMINATION, crashes[0].category)
        assertEquals(EvidenceConfidence.POSSIBLE, crashes[0].confidence)
        assertEquals("com.example.sync", crashes[0].packageName)
    }

    @Test
    fun `detects ANR and native crash indicators`() {
        val lines = listOf(
            "11-30 12:10:00.000 1000 1020 E ActivityManager: ANR in com.example.video (com.example.video/.PlayerActivity)",
            "11-30 12:11:00.000 8888 8890 F libc: Fatal signal 11 (SIGSEGV), code 1 (SEGV_MAPERR)"
        ).mapNotNull { LogParser.parseLine(it, "main", 2026) }

        val crashes = CrashEvidenceParser.analyze("INV-3", lines, shizukuAuthorized = true)
        assertEquals(2, crashes.size)
        assertEquals(CrashCategory.ANR, crashes[0].category)
        assertEquals("com.example.video", crashes[0].packageName)
        assertEquals(CrashCategory.NATIVE_CRASH, crashes[1].category)
    }
}
