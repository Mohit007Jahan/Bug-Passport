package com.bugpassport.reportgenerator

import com.bugpassport.security.RedactionConfig
import com.bugpassport.storage.AnnotationEntity
import com.bugpassport.storage.BoundedLogEntity
import com.bugpassport.storage.InvestigationEntity
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.util.zip.ZipInputStream

class ReportGeneratorAndExporterTest {

    private fun sampleSession() = InvestigationEntity(
        id = "INV/unsafe:123",
        title = "Checkout Freeze",
        problemDescription = "Froze with user=qa@example.com",
        reproductionSteps = "1. Tap Pay",
        targetPackageName = "com.example.shop",
        status = "COMPLETED",
        startedAtMs = 1700000000000L,
        endedAtMs = 1700000060000L,
        selectedSourcesJson = """["DEVICE_INFO","OWN_LOGS"]""",
        shizukuStateAtStart = "NOT_RUNNING",
        privilegeAtStart = "NONE",
        deviceInfoJson = """{"manufacturer":"Google","model":"Pixel","androidVersion":"13","apiLevel":33}""",
        logCount = 0,
        errorCount = 0,
        crashCount = 0,
        annotationCount = 1,
        collectionWarningsJson = """["Shizuku unavailable"]""",
        summary = "Session completed."
    )

    @Test
    fun `generates complete report even with empty logs and redacts sensitive fields`() {
        val report = ReportGenerator.build(
            session = sampleSession(),
            crashes = emptyList(),
            timeline = emptyList(),
            annotations = listOf(
                AnnotationEntity("a1", "INV/unsafe:123", 1700000010000L, 1700000010000L, "Token Bearer abcdef123456", null, null, null)
            ),
            logs = emptyList(),
            capabilitiesUsed = listOf("DEVICE_INFO", "OWN_LOGS"),
            redactionConfig = RedactionConfig()
        )

        assertTrue(report.plainText.contains("BUG PASSPORT DIAGNOSTIC REPORT"))
        assertTrue(report.plainText.contains("[USER-PROVIDED INFORMATION]"))
        assertTrue(report.plainText.contains("[DIRECTLY COLLECTED EVIDENCE]"))
        assertTrue(report.plainText.contains("[POSSIBLE INTERPRETATIONS & EVIDENCE LIMITATIONS]"))
        assertFalse(report.plainText.contains("qa@example.com"))
        assertFalse(report.plainText.contains("abcdef123456"))
        assertTrue(report.plainText.contains("No diagnostic logs captured"))
    }

    @Test
    fun `exports TXT JSON and ZIP archive with safe filenames`() {
        val tempDir = File(System.getProperty("java.io.tmpdir"), "bp_export_test_${System.currentTimeMillis()}")
        try {
            val report = ReportGenerator.build(
                session = sampleSession(),
                crashes = emptyList(),
                timeline = emptyList(),
                annotations = emptyList(),
                logs = listOf(
                    BoundedLogEntity("l1", "INV/unsafe:123", 1700000005000L, "12:00:05.000", 10, 10, "I", "Test", "Log line", "own")
                ),
                capabilitiesUsed = listOf("DEVICE_INFO"),
                redactionConfig = RedactionConfig()
            )
            val exporter = ReportExporter(null)

            val txtRes = exporter.exportToDirectory(tempDir, report, "TXT", false, emptyList())
            assertTrue(txtRes.success)
            assertFalse(txtRes.fileName.contains("/"))
            assertFalse(txtRes.fileName.contains(":"))

            val jsonRes = exporter.exportToDirectory(tempDir, report, "JSON", false, emptyList())
            assertTrue(jsonRes.success)

            val zipRes = exporter.exportToDirectory(tempDir, report, "ZIP", false, emptyList())
            assertTrue(zipRes.success)
            val zipFile = File(tempDir, zipRes.fileName)
            assertTrue(zipFile.exists())

            val entries = mutableSetOf<String>()
            ZipInputStream(zipFile.inputStream()).use { zis ->
                while (true) {
                    val entry = zis.nextEntry ?: break
                    entries.add(entry.name)
                }
            }
            assertEquals(
                setOf("report.txt", "report.json", "selected_logs.txt", "timeline.json", "metadata.json"),
                entries
            )
        } finally {
            tempDir.deleteRecursively()
        }
    }
}
