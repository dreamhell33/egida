package com.dreamhell.egida

import android.content.Context
import android.content.pm.PackageManager
import android.media.MediaScannerConnection
import android.os.Build
import android.os.Environment
import java.io.File
import org.json.JSONArray
import org.json.JSONObject

/**
 * Carpeta «Finance» en la raíz del almacenamiento del teléfono. El cliente conecta el teléfono al
 * computador, copia ahí su Excel y la app lo encuentra sola, sin depender del gestor de archivos
 * del teléfono. La app solo lee y mueve archivos dentro de esta carpeta.
 */
internal object Inbox {
    /** Empieza por «0» para quedar de primera al abrir el teléfono desde el computador. */
    const val DIR = "0 FINANCE - Excel aqui"
    private const val OLD = "Finance"
    private const val DONE = "Importados"
    private const val README = "LEEME.txt"
    private const val MAX = 15_000_000L
    private val EXT = setOf("xlsx", "csv", "txt", "xls")

    private fun dir() = File(Environment.getExternalStorageDirectory(), DIR)

    fun granted(context: Context): Boolean =
        if (Build.VERSION.SDK_INT >= 30) Environment.isExternalStorageManager()
        else context.checkSelfPermission(android.Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED

    /** Crea la carpeta (y la deja visible desde el computador). Devuelve false si no hay permiso o no se pudo. */
    fun ensure(context: Context): Boolean = runCatching {
        if (!granted(context)) return false
        val d = dir()
        val old = File(Environment.getExternalStorageDirectory(), OLD)
        if (!d.exists() && old.isDirectory) old.renameTo(d)
        if (!d.isDirectory && !d.mkdirs()) return false
        File(d, DONE).mkdirs()
        val readme = File(d, README)
        if (!readme.exists()) {
            readme.writeText(
                "CARPETA DE FINANCE MOBILE\r\n\r\n" +
                "PASO 1: copia aqui tu archivo de Excel (.xlsx) o CSV.\r\n" +
                "PASO 2: abre Finance en el telefono.\r\n" +
                "PASO 3: toca Importar cuando la app te avise.\r\n\r\n" +
                "Al abrir Finance en el telefono, la app los encuentra y te ofrece importarlos.\r\n" +
                "Despues de importar, cada archivo pasa a la carpeta \"Importados\".\r\n\r\n" +
                "La primera fila de cada hoja debe tener los titulos (Cliente, Telefono, Valor, Fecha...).\r\n"
            )
            // Sin esto, algunos teléfonos no muestran la carpeta al conectarlos al computador.
            MediaScannerConnection.scanFile(context, arrayOf(readme.absolutePath), null, null)
        }
        true
    }.getOrDefault(false)

    private fun safe(name: String) = name.isNotBlank() && name.length < 200 && !name.contains('/') && !name.contains('\\') && name != ".." && name != "."

    fun list(context: Context): String = runCatching {
        val out = JSONArray()
        if (ensure(context)) dir().listFiles()?.filter {
            it.isFile && it.name != README && !it.name.startsWith(".") && it.extension.lowercase() in EXT && it.length() in 1..MAX
        }?.sortedByDescending { it.lastModified() }?.take(40)?.forEach {
            out.put(JSONObject().put("n", it.name).put("s", it.length()).put("t", it.lastModified()))
        }
        out.toString()
    }.getOrDefault("[]")

    /** Excel o CSV que ya están en el teléfono (Descargas, Documentos, WhatsApp, Bluetooth), para no tener que buscarlos a mano. */
    fun find(context: Context): String = runCatching {
        val out = JSONArray()
        if (!granted(context)) return "[]"
        val root = Environment.getExternalStorageDirectory()
        val places = listOf(
            "Download" to "Descargas", "Documents" to "Documentos", "Bluetooth" to "Bluetooth", "" to "Almacenamiento",
            "Android/media/com.whatsapp/WhatsApp/Media/WhatsApp Documents" to "WhatsApp",
            "Android/media/com.whatsapp.w4b/WhatsApp Business/Media/WhatsApp Business Documents" to "WhatsApp Business",
            "WhatsApp/Media/WhatsApp Documents" to "WhatsApp", "Telegram/Telegram Documents" to "Telegram", "Download/Telegram" to "Telegram")
        val found = ArrayList<Pair<File, String>>()
        for ((rel, label) in places) {
            val d = if (rel.isEmpty()) root else File(root, rel)
            val level1 = d.listFiles() ?: continue
            for (a in level1) {
                if (a.isFile) found.add(a to label)
                else if (rel.isNotEmpty() && a.isDirectory && !a.name.startsWith(".")) a.listFiles()?.filter { it.isFile }?.forEach { found.add(it to label) }
            }
        }
        found.filter { it.first.name != README && !it.first.name.startsWith(".") && it.first.extension.lowercase() in setOf("xlsx", "csv", "xls") && it.first.length() in 1..MAX }
            .distinctBy { it.first.absolutePath }.sortedByDescending { it.first.lastModified() }.take(40).forEach {
                out.put(JSONObject().put("n", it.first.name).put("p", it.first.absolutePath.removePrefix(root.absolutePath).trimStart('/'))
                    .put("d", it.second).put("s", it.first.length()).put("t", it.first.lastModified()))
            }
        out.toString()
    }.getOrDefault("[]")

    /** Lee un archivo por su ruta dentro del almacenamiento (de la lista de find). Nunca sale del almacenamiento compartido. */
    fun readPath(context: Context, rel: String): ByteArray? = runCatching {
        if (!granted(context) || rel.isBlank() || rel.length > 400 || rel.contains("..")) return null
        val root = Environment.getExternalStorageDirectory().canonicalFile
        val f = File(root, rel).canonicalFile
        if (!f.path.startsWith(root.path + File.separator) || f.extension.lowercase() !in EXT) return null
        if (!f.isFile || f.length() !in 1..MAX) null else f.readBytes()
    }.getOrNull()

    fun read(context: Context, name: String): ByteArray? = runCatching {
        if (!safe(name) || !granted(context)) return null
        val f = File(dir(), name)
        if (!f.isFile || f.length() !in 1..MAX) null else f.readBytes()
    }.getOrNull()

    /** Ya importado: pasa a «Importados» para que no vuelva a aparecer. */
    fun done(context: Context, name: String) {
        runCatching {
            if (!safe(name) || !granted(context)) return
            val f = File(dir(), name)
            if (!f.isFile) return
            val to = File(dir(), DONE).apply { mkdirs() }
            var target = File(to, name)
            if (target.exists()) target = File(to, f.nameWithoutExtension + "_" + System.currentTimeMillis() + "." + f.extension)
            if (f.renameTo(target)) MediaScannerConnection.scanFile(context, arrayOf(f.absolutePath, target.absolutePath), null, null)
        }
    }
}
