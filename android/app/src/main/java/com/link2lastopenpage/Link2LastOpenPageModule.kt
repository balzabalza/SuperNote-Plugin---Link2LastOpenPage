package com.link2lastopenpage

import android.content.ContentValues
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.DisplayMetrics
import android.view.WindowManager
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File
import java.io.RandomAccessFile
import java.nio.charset.StandardCharsets
import android.util.Base64
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class Link2LastOpenPageModule(
    private val context: ReactApplicationContext
) : ReactContextBaseJavaModule(context) {

    override fun getName(): String = "Link2LastOpenPageNative"

    override fun getConstants(): Map<String, Any> = mapOf(
        "diagnosticLogLocation" to "Document/Link2LastOpenPage/Link2LastOpenPage-diagnostic.txt"
    )

    private fun writeDiagnosticLine(message: String) {
        val stamp = SimpleDateFormat("yyyy-MM-dd HH:mm:ss.SSS", Locale.US).format(Date())
        val line = "[$stamp] $message\n"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val resolver = context.contentResolver
            val collection = MediaStore.Files.getContentUri("external")
            val relativePath = "Document/Link2LastOpenPage/"
            val selection = "${MediaStore.MediaColumns.DISPLAY_NAME}=? AND ${MediaStore.MediaColumns.RELATIVE_PATH}=?"
            val args = arrayOf("Link2LastOpenPage-diagnostic.txt", relativePath)
            var uri = resolver.query(collection, arrayOf(MediaStore.MediaColumns._ID), selection, args, null)?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val id = cursor.getLong(cursor.getColumnIndexOrThrow(MediaStore.MediaColumns._ID))
                    android.content.ContentUris.withAppendedId(collection, id)
                } else null
            }
            if (uri == null) {
                val values = ContentValues().apply {
                    put(MediaStore.MediaColumns.DISPLAY_NAME, "Link2LastOpenPage-diagnostic.txt")
                    put(MediaStore.MediaColumns.MIME_TYPE, "text/plain")
                    put(MediaStore.MediaColumns.RELATIVE_PATH, relativePath)
                    put(MediaStore.MediaColumns.IS_PENDING, 0)
                }
                uri = resolver.insert(collection, values) ?: throw IllegalStateException("Could not create diagnostic log in Document/Link2LastOpenPage")
            }
            resolver.openOutputStream(uri, "wa")?.bufferedWriter(Charsets.UTF_8)?.use { it.write(line) }
                ?: throw IllegalStateException("Could not open diagnostic log for writing")
        } else {
            @Suppress("DEPRECATION")
            val document = File(Environment.getExternalStorageDirectory(), "Document")
            val folder = File(document, "Link2LastOpenPage")
            if (!folder.exists() && !folder.mkdirs()) throw IllegalStateException("Could not create ${folder.absolutePath}")
            File(folder, "Link2LastOpenPage-diagnostic.txt").appendText(line, Charsets.UTF_8)
        }
    }

    @ReactMethod
    fun appendDiagnosticLog(message: String, promise: Promise) {
        try {
            writeDiagnosticLine(message)
            promise.resolve(true)
        } catch (error: Exception) {
            android.util.Log.e("Link2LastOpenPage", "Diagnostic log write failed", error)
            promise.reject("DIAGNOSTIC_LOG_FAILED", error)
        }
    }

    private data class NoteFooter(
        val footerOffset: Long,
        val body: String,
        val pageCount: Int
    )

    private fun readUInt32LE(file: RandomAccessFile, offset: Long): Long {
        require(offset >= 0 && offset + 4 <= file.length()) { "Invalid NOTE offset: $offset" }
        file.seek(offset)
        val b0 = file.read()
        val b1 = file.read()
        val b2 = file.read()
        val b3 = file.read()
        require(b0 >= 0 && b1 >= 0 && b2 >= 0 && b3 >= 0) { "Unexpected end of NOTE file" }
        return (b0.toLong() and 0xff) or
            ((b1.toLong() and 0xff) shl 8) or
            ((b2.toLong() and 0xff) shl 16) or
            ((b3.toLong() and 0xff) shl 24)
    }

    /** Reads and validates the X2 NOTE footer directory without invoking the handwriting SDK. */
    private fun readNoteFooter(file: RandomAccessFile): NoteFooter {
        val length = file.length()
        require(length >= 12) { "NOTE file is too small to contain a footer" }
        val tail = ByteArray(4)
        file.seek(length - 8)
        file.readFully(tail)
        require(String(tail, StandardCharsets.US_ASCII) == "tail") { "NOTE footer marker was not found" }

        val footerOffset = readUInt32LE(file, length - 4)
        require(footerOffset >= 4 && footerOffset + 4 <= length - 8) { "Invalid NOTE footer offset: $footerOffset" }
        val footerLength = readUInt32LE(file, footerOffset)
        require(footerLength in 1..(1024L * 1024L)) { "Invalid NOTE footer length: $footerLength" }
        require(footerOffset + 4 + footerLength <= length - 8) { "NOTE footer extends beyond file boundary" }

        val footerBytes = ByteArray(footerLength.toInt())
        file.seek(footerOffset + 4)
        file.readFully(footerBytes)
        val body = String(footerBytes, StandardCharsets.ISO_8859_1)

        val pagePattern = Regex("<PAGE(\\d+):(\\d+)>" )
        val pages = pagePattern.findAll(body).map { match ->
            val pageNumber = match.groupValues[1].toIntOrNull()
                ?: throw IllegalArgumentException("Invalid page number in NOTE footer")
            val pageOffset = match.groupValues[2].toLongOrNull()
                ?: throw IllegalArgumentException("Invalid page offset in NOTE footer")
            require(pageNumber >= 1 && pageOffset >= 4 && pageOffset + 4 <= footerOffset) {
                "Invalid PAGE$pageNumber entry in NOTE footer"
            }
            val pageBlockLength = readUInt32LE(file, pageOffset)
            require(pageBlockLength in 1..(16L * 1024L * 1024L) && pageOffset + 4 + pageBlockLength <= footerOffset) {
                "Invalid metadata block for PAGE$pageNumber"
            }
            pageNumber
        }.toList().distinct().sorted()
        require(pages.isNotEmpty()) { "No page entries were found in NOTE footer" }
        require(pages == (1..pages.size).toList()) { "NOTE page directory is not contiguous" }
        return NoteFooter(footerOffset, body, pages.size)
    }

    private fun readTag(metadata: String, tag: String): String? {
        val match = Regex("<" + Regex.escape(tag) + ":([^>]*)>").find(metadata)
        return match?.groupValues?.get(1)
    }

    private fun readLinkMetadata(file: RandomAccessFile, offset: Long, sourcePath: String, page: Int): com.facebook.react.bridge.WritableMap? {
        require(offset >= 4 && offset + 4 <= file.length()) { "Invalid link metadata offset: $offset" }
        val blockLength = readUInt32LE(file, offset)
        require(blockLength in 1..(2L * 1024L * 1024L) && offset + 4 + blockLength <= file.length()) {
            "Invalid link metadata block length"
        }
        // Link metadata is at the beginning of the block; the optional preview image follows it.
        val bytesToRead = minOf(blockLength, 8192L).toInt()
        val bytes = ByteArray(bytesToRead)
        file.seek(offset + 4)
        file.readFully(bytes)
        val metadata = String(bytes, StandardCharsets.ISO_8859_1)
        val linkType = readTag(metadata, "LINKTYPE")?.toIntOrNull() ?: return null
        val linkDirection = readTag(metadata, "LINKINOUT")?.toIntOrNull() ?: return null
        if (linkType != 1 || linkDirection != 0) return null

        val rect = readTag(metadata, "LINKRECT") ?: return null
        val rectParts = rect.split(',').mapNotNull { it.trim().toDoubleOrNull() }
        if (rectParts.size != 4) return null
        val (left, top, width, height) = rectParts
        if (!left.isFinite() || !top.isFinite() || !width.isFinite() || !height.isFinite() || width <= 0 || height <= 0) return null

        val encodedPath = readTag(metadata, "LINKFILE") ?: return null
        val targetPath = try {
            String(Base64.decode(encodedPath, Base64.DEFAULT), StandardCharsets.UTF_8).trim()
        } catch (_: Exception) { return null }
        if (!targetPath.endsWith(".note", ignoreCase = true)) return null

        return Arguments.createMap().apply {
            putString("notePath", sourcePath)
            putInt("page", page)
            putDouble("left", left)
            putDouble("top", top)
            putDouble("right", left + width)
            putDouble("bottom", top + height)
            putString("targetPath", targetPath)
        }
    }

    @ReactMethod
    fun getNotePageCount(notePath: String, promise: Promise) {
        try {
            require(notePath.endsWith(".note", ignoreCase = true)) { "Only Supernote NOTE files are supported" }
            val file = File(notePath)
            require(file.isFile && file.canRead()) { "Cannot read NOTE file: $notePath. Check Supernote FILE:READ permission." }
            val count = RandomAccessFile(file, "r").use { readNoteFooter(it).pageCount }
            android.util.Log.i("Link2LastOpenPage", "Read NOTE page count $count from $notePath")
            writeDiagnosticLine("NATIVE_NOTE_PAGE_COUNT path=$notePath count=$count")
            promise.resolve(count)
        } catch (error: Exception) {
            android.util.Log.e("Link2LastOpenPage", "NOTE page count read failed", error)
            promise.reject("NOTE_PAGE_COUNT_FAILED", error.message, error)
        }
    }

    @ReactMethod
    fun readNoteLinks(notePath: String, page: Int, promise: Promise) {
        try {
            require(notePath.endsWith(".note", ignoreCase = true)) { "Only Supernote NOTE files are supported" }
            require(page >= 1) { "Page number must be >= 1" }
            val file = File(notePath)
            require(file.isFile && file.canRead()) { "Cannot read NOTE file: $notePath. Check Supernote FILE:READ permission." }
            val links = RandomAccessFile(file, "r").use { raf ->
                val footer = readNoteFooter(raf)
                val pattern = Regex("<LINKO_([^:>]+):(\\d+)>" )
                val result = Arguments.createArray()
                pattern.findAll(footer.body).forEach { match ->
                    val key = match.groupValues[1]
                    if (key.length < 4) return@forEach
                    val linkPage = key.substring(0, 4).toIntOrNull() ?: return@forEach
                    if (linkPage != page) return@forEach
                    val metadataOffset = match.groupValues[2].toLongOrNull() ?: return@forEach
                    val link = readLinkMetadata(raf, metadataOffset, notePath, page)
                    if (link != null) result.pushMap(link)
                }
                result
            }
            writeDiagnosticLine("NATIVE_NOTE_LINKS_READ path=$notePath page=$page count=${links.size()}")
            promise.resolve(links)
        } catch (error: Exception) {
            android.util.Log.e("Link2LastOpenPage", "NOTE link read failed", error)
            promise.reject("NOTE_LINKS_READ_FAILED", error.message, error)
        }
    }

    @ReactMethod
    fun openNoteAtPage(notePath: String, oneBasedPage: Int, promise: Promise) {
        try {
            require(notePath.endsWith(".note", ignoreCase = true)) {
                "Only Supernote NOTE files are supported"
            }
            require(oneBasedPage >= 1) { "Page number must be 1-based and >= 1" }

            val intent = Intent(Intent.ACTION_VIEW).apply {
                component = ComponentName(
                    "com.ratta.supernote.note",
                    "com.ratta.supernote.note.view.NoteInsidePagesActivity"
                )
                putExtra("file_path", notePath)
                putExtra("page", oneBasedPage)
                // Keep ACTION_VIEW and the explicit 1-based page extra. MULTIPLE_TASK asks Android
                // to create a fresh task instead of foregrounding a note-editor task that
                // may retain its previously visited page. NEW_TASK is required with this flag.
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_MULTIPLE_TASK)
            }
            android.util.Log.i("Link2LastOpenPage", "Opening NOTE $notePath at explicit page $oneBasedPage")
            try {
                writeDiagnosticLine("NATIVE_OPEN_INTENT path=$notePath page=$oneBasedPage action=${intent.action} component=${intent.component} flags=${intent.flags} multipleTask=${intent.flags and Intent.FLAG_ACTIVITY_MULTIPLE_TASK != 0}")
            } catch (logError: Exception) {
                android.util.Log.e("Link2LastOpenPage", "Could not write native open diagnostic", logError)
            }
            context.startActivity(intent)
            promise.resolve(true)
        } catch (error: Exception) {
            promise.reject("OPEN_NOTE_FAILED", error)
        }
    }
}
