package com.bugpassport.reportgenerator

import android.content.Context
import android.net.Uri
import com.bugpassport.storage.AnnotationEntity
import org.json.JSONObject
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.atomic.AtomicBoolean
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

data class ExportOutcome(
    val success: Boolean,
    val format: String,
    val fileUri: String?,
    val fileName: String,
    val bytesWritten: Long,
    val errorMessage: String? = null
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("success", success)
        put("format", format)
        put("fileUri", fileUri ?: JSONObject.NULL)
        put("fileName", fileName)
        put("bytesWritten", bytesWritten)
        if (errorMessage != null) put("errorMessage", errorMessage)
    }
}

class ReportExporter(private val context: Context? = null) {

    private val cancelled = AtomicBoolean(false)

    fun cancel() {
        cancelled.set(true)
    }

    fun resetCancellation() {
        cancelled.set(false)
    }

    fun sanitizeFileName(raw: String): String {
        val cleaned = raw.replace(Regex("""[^a-zA-Z0-9._-]"""), "_")
            .replace(Regex("""_+"""), "_")
            .trim('_')
        return cleaned.ifEmpty { "bug_passport_report" }.take(80)
    }

    fun exportToDirectory(
        outputDir: File,
        report: BuiltReport,
        format: String,
        includeScreenshots: Boolean,
        annotations: List<AnnotationEntity>
    ): ExportOutcome {
        resetCancellation()
        if (!outputDir.exists()) {
            outputDir.mkdirs()
        }

        val safeBase = sanitizeFileName("bug-passport-${report.sessionId}")
        val ext = when (format.uppercase()) {
            "TXT" -> "txt"
            "JSON" -> "json"
            "ZIP" -> "zip"
            else -> return ExportOutcome(false, format, null, "", 0L, "Unsupported export format: $format")
        }

        val targetFile = File(outputDir, "$safeBase.$ext")

        return try {
            if (cancelled.get()) {
                return ExportOutcome(false, format, null, targetFile.name, 0L, "Export cancelled by user.")
            }

            when (ext) {
                "txt" -> targetFile.writeText(report.plainText, Charsets.UTF_8)
                "json" -> targetFile.writeText(report.jsonContent, Charsets.UTF_8)
                "zip" -> writeZipPackage(targetFile, report, includeScreenshots, annotations)
            }

            if (cancelled.get()) {
                targetFile.delete()
                return ExportOutcome(false, format, null, targetFile.name, 0L, "Export cancelled by user.")
            }

            ExportOutcome(
                success = true,
                format = format.uppercase(),
                fileUri = targetFile.toURI().toString(),
                fileName = targetFile.name,
                bytesWritten = targetFile.length()
            )
        } catch (e: Exception) {
            ExportOutcome(
                success = false,
                format = format.uppercase(),
                fileUri = null,
                fileName = targetFile.name,
                bytesWritten = 0L,
                errorMessage = e.message ?: "Failed to write export file."
            )
        }
    }

    private fun writeZipPackage(
        targetFile: File,
        report: BuiltReport,
        includeScreenshots: Boolean,
        annotations: List<AnnotationEntity>
    ) {
        ZipOutputStream(BufferedOutputStream(FileOutputStream(targetFile))).use { zos ->
            fun addTextEntry(name: String, content: String) {
                if (cancelled.get()) throw InterruptedException("Cancelled")
                zos.putNextEntry(ZipEntry(name))
                zos.write(content.toByteArray(Charsets.UTF_8))
                zos.closeEntry()
            }

            addTextEntry("report.txt", report.plainText)
            addTextEntry("report.json", report.jsonContent)
            addTextEntry("selected_logs.txt", report.selectedLogsText)
            addTextEntry("timeline.json", report.timelineJson)
            addTextEntry("metadata.json", report.metadataJson)

            if (includeScreenshots && context != null) {
                annotations.forEachIndexed { idx, ann ->
                    val uriStr = ann.screenshotUri ?: return@forEachIndexed
                    if (cancelled.get()) throw InterruptedException("Cancelled")
                    try {
                        val uri = Uri.parse(uriStr)
                        context.contentResolver.openInputStream(uri)?.use { input ->
                            val safeImgName = sanitizeFileName(ann.screenshotLabel ?: "screenshot_${idx + 1}.png")
                            zos.putNextEntry(ZipEntry("attachments/$safeImgName"))
                            input.copyTo(zos)
                            zos.closeEntry()
                        }
                    } catch (_: Exception) {
                        // Missing or revoked URI does not fail the rest of the ZIP export
                    }
                }
            }
        }
    }
}
