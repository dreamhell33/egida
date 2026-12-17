package com.dreamhell.egida

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.util.Base64
import java.io.File

/**
 * Imágenes del negocio que guarda la app: la carta (para enviarla por WhatsApp sin buscarla en la galería)
 * y el banner o logo que se ve arriba. Se guardan reducidas, en JPEG, dentro de la carpeta privada de la app.
 */
internal object Images {
    val KINDS = setOf("carta", "logo")

    fun file(context: Context, kind: String) = File(context.filesDir, "img_$kind.jpg")

    fun save(context: Context, kind: String, uri: Uri): Boolean = runCatching {
        require(kind in KINDS)
        val max = if (kind == "logo") 1000 else 1800
        val cr = context.contentResolver
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        cr.openInputStream(uri)!!.use { BitmapFactory.decodeStream(it, null, bounds) }
        var sample = 1
        while (maxOf(bounds.outWidth, bounds.outHeight) / sample > max * 2) sample *= 2
        val src = cr.openInputStream(uri)!!.use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample }) }!!
        val rot = runCatching {
            cr.openInputStream(uri)!!.use {
                when (ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1)) { 3 -> 180f; 6 -> 90f; 8 -> 270f; else -> 0f }
            }
        }.getOrDefault(0f)
        val big = maxOf(src.width, src.height)
        val k = if (big > max) max.toFloat() / big else 1f
        val turned = if (k < 1f || rot != 0f) Bitmap.createBitmap(src, 0, 0, src.width, src.height, Matrix().apply { postScale(k, k); postRotate(rot) }, true) else src
        // Fondo blanco: un logo PNG transparente saldría negro al pasarlo a JPEG.
        val out = Bitmap.createBitmap(turned.width, turned.height, Bitmap.Config.ARGB_8888)
        Canvas(out).apply { drawColor(Color.WHITE); drawBitmap(turned, 0f, 0f, null) }
        file(context, kind).outputStream().use { out.compress(Bitmap.CompressFormat.JPEG, 88, it) }
        true
    }.getOrDefault(false)

    /** La imagen lista para mostrarla en la pantalla, o "" si no hay. */
    fun data(context: Context, kind: String): String = runCatching {
        val f = file(context, kind)
        if (kind !in KINDS || !f.exists()) "" else "data:image/jpeg;base64," + Base64.encodeToString(f.readBytes(), Base64.NO_WRAP)
    }.getOrDefault("")

    fun delete(context: Context, kind: String) { if (kind in KINDS) runCatching { file(context, kind).delete() } }
}
