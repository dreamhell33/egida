package com.dreamhell.egida

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.os.Environment
import android.os.ParcelFileDescriptor
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import java.io.ByteArrayInputStream
import java.io.File

/**
 * Lector de texto (OCR) sin conexión: el modelo va dentro del APK (ML Kit "bundled").
 * La foto se lee, se convierte a renglones y se borra; nunca sale del teléfono.
 */
internal object Ocr {
    /** Devuelve los renglones de la foto, de arriba abajo, uniendo lo que está a la misma altura. */
    fun read(context: Context, picked: Uri?, done: (String?) -> Unit) {
        val bitmap = runCatching { decode(context, picked) }.getOrNull()
        PhotoProvider.tempFile(context).delete()
        if (bitmap == null) { done(null); return }
        TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS).process(InputImage.fromBitmap(bitmap, 0))
            .addOnSuccessListener { text ->
                val lines = text.textBlocks.flatMap { it.lines }.mapNotNull { l -> l.boundingBox?.let { Triple(it, l.text, it.height()) } }
                    .sortedBy { it.first.centerY() }
                val rows = mutableListOf<MutableList<Triple<android.graphics.Rect, String, Int>>>()
                for (l in lines) {
                    val last = rows.lastOrNull()
                    val ref = last?.first()
                    if (ref != null && Math.abs(l.first.centerY() - ref.first.centerY()) < 0.6f * maxOf(ref.third, l.third)) last.add(l)
                    else rows.add(mutableListOf(l))
                }
                done(rows.joinToString("\n") { r -> r.sortedBy { it.first.left }.joinToString("  ") { it.second } })
            }
            .addOnFailureListener { done(null) }
    }

    /** Código de barras de la foto (EAN, UPC, Code 128/39, ITF, QR). Sin conexión; la foto se borra. */
    fun barcode(context: Context, done: (String?) -> Unit) {
        val bitmap = runCatching { decode(context, null) }.getOrNull()
        PhotoProvider.tempFile(context).delete()
        if (bitmap == null) { done(null); return }
        val hints = mapOf(com.google.zxing.DecodeHintType.TRY_HARDER to true, com.google.zxing.DecodeHintType.POSSIBLE_FORMATS to listOf(
            com.google.zxing.BarcodeFormat.EAN_13, com.google.zxing.BarcodeFormat.EAN_8, com.google.zxing.BarcodeFormat.UPC_A, com.google.zxing.BarcodeFormat.UPC_E,
            com.google.zxing.BarcodeFormat.CODE_128, com.google.zxing.BarcodeFormat.CODE_39, com.google.zxing.BarcodeFormat.ITF, com.google.zxing.BarcodeFormat.QR_CODE))
        fun tryRead(b: Bitmap): String? = runCatching {
            val px = IntArray(b.width * b.height); b.getPixels(px, 0, b.width, 0, 0, b.width, b.height)
            com.google.zxing.MultiFormatReader().decode(com.google.zxing.BinaryBitmap(com.google.zxing.common.HybridBinarizer(com.google.zxing.RGBLuminanceSource(b.width, b.height, px))), hints).text
        }.getOrNull()
        var found: String? = null
        for (max in intArrayOf(1600, 1000, 2400)) {
            val k = max.toFloat() / maxOf(bitmap.width, bitmap.height)
            val small = if (k < 1f) Bitmap.createScaledBitmap(bitmap, (bitmap.width * k).toInt(), (bitmap.height * k).toInt(), true) else bitmap
            found = tryRead(small) ?: tryRead(Bitmap.createBitmap(small, 0, 0, small.width, small.height, Matrix().apply { postRotate(90f) }, true))
            if (found != null || k >= 1f) break
        }
        done(found)
    }

    private fun decode(context: Context, picked: Uri?): Bitmap {
        val raw = if (picked != null) context.contentResolver.openInputStream(picked)!!.use { it.readBytes() }
            else PhotoProvider.tempFile(context).readBytes()
        require(raw.size in 100..40_000_000)
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(raw, 0, raw.size, bounds)
        var sample = 1
        while (maxOf(bounds.outWidth, bounds.outHeight) / sample > 3200) sample *= 2
        val bitmap = BitmapFactory.decodeByteArray(raw, 0, raw.size, BitmapFactory.Options().apply { inSampleSize = sample })!!
        val turn = when (ExifInterface(ByteArrayInputStream(raw)).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1)) {
            ExifInterface.ORIENTATION_ROTATE_90 -> 90f
            ExifInterface.ORIENTATION_ROTATE_180 -> 180f
            ExifInterface.ORIENTATION_ROTATE_270 -> 270f
            else -> 0f
        }
        return if (turn == 0f) bitmap
            else Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, Matrix().apply { postRotate(turn) }, true)
    }
}

/** Entrega a la cámara un archivo temporal privado donde dejar la foto. */
class PhotoProvider : ContentProvider() {
    override fun onCreate() = true
    private fun isRep(uri: Uri) = uri.pathSegments.size == 2 && uri.pathSegments[0] == "rep"
    private fun isNota(uri: Uri) = uri.pathSegments.size == 2 && uri.pathSegments[0] == "nota"
    private fun isDoc(uri: Uri) = uri.pathSegments.size == 2 && uri.pathSegments[0] == "doc"
    private fun notaName(uri: Uri) = File(uri.lastPathSegment ?: "x").name
    private fun mimeOf(n: String) = n.lowercase().let { when {
        it.endsWith(".pdf") -> "application/pdf"
        it.endsWith(".xlsx") -> "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        it.endsWith(".xls") -> "application/vnd.ms-excel"
        it.endsWith(".docx") -> "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        it.endsWith(".doc") -> "application/msword"
        it.endsWith(".csv") -> "text/csv"
        it.endsWith(".txt") -> "text/plain"
        it.endsWith(".png") -> "image/png"
        it.endsWith(".jpg") || it.endsWith(".jpeg") -> "image/jpeg"
        else -> "application/octet-stream" } }
    override fun getType(uri: Uri) = when {
        isNota(uri) -> mimeOf(notaName(uri))
        isDoc(uri) -> mimeOf(notaName(uri))
        isRep(uri) -> "text/csv"
        uri.lastPathSegment == "pdf" -> "application/pdf"
        else -> "image/jpeg"
    }
    /** WhatsApp y otras apps preguntan el nombre y el tamaño del archivo antes de aceptarlo. */
    override fun query(uri: Uri, p: Array<String>?, s: String?, a: Array<String>?, o: String?): Cursor? {
        val f = fileFor(uri)
        val name = when { isNota(uri) -> notaName(uri); isDoc(uri) -> notaName(uri); isRep(uri) -> (uri.lastPathSegment ?: "reporte.csv"); else -> (uri.lastPathSegment ?: "imagen") + ".jpg" }
        return android.database.MatrixCursor(arrayOf(android.provider.OpenableColumns.DISPLAY_NAME, android.provider.OpenableColumns.SIZE))
            .apply { addRow(arrayOf<Any>(name, f.length())) }
    }
    private fun fileFor(uri: Uri): File {
        if (isNota(uri)) return File(File(Environment.getExternalStorageDirectory(), "EGIDA/Notas"), notaName(uri))
        if (isDoc(uri)) return File(File(Environment.getExternalStorageDirectory(), "EGIDA/Documentos"), notaName(uri))
        if (isRep(uri)) return File(File(context!!.cacheDir, "reportes"), File(uri.lastPathSegment ?: "x").name)
        val k = uri.lastPathSegment ?: ""; if (k == "pdf") return File(context!!.cacheDir, "view.pdf")
        return if (k in Images.KINDS) Images.file(context!!, k) else tempFile(context!!)
    }
    override fun insert(uri: Uri, values: ContentValues?): Uri? = null
    override fun delete(uri: Uri, s: String?, a: Array<String>?) = 0
    override fun update(uri: Uri, v: ContentValues?, s: String?, a: Array<String>?) = 0
    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor {
        // La planilla de notas se abre con lectura-escritura para que el editor guarde en el mismo archivo.
        if (isNota(uri) || isDoc(uri)) return ParcelFileDescriptor.open(fileFor(uri),
            if (mode.contains('w')) ParcelFileDescriptor.MODE_READ_WRITE or ParcelFileDescriptor.MODE_CREATE else ParcelFileDescriptor.MODE_READ_ONLY)
        return ParcelFileDescriptor.open(fileFor(uri),
            if (mode.contains('w') && !isRep(uri) && (uri.lastPathSegment ?: "") !in Images.KINDS) ParcelFileDescriptor.MODE_READ_WRITE or ParcelFileDescriptor.MODE_CREATE or ParcelFileDescriptor.MODE_TRUNCATE
            else ParcelFileDescriptor.MODE_READ_ONLY)
    }

    companion object {
        fun tempFile(ctx: Context) = File(ctx.cacheDir, "ocr_tmp.jpg")
    }
}
