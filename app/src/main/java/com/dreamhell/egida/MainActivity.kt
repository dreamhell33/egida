package com.dreamhell.egida

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.SystemClock
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.JsPromptResult
import android.webkit.JsResult
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import java.io.File
import java.security.KeyStore
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/**
 * Cáscara nativa de Finance Mobile (misma base que Amire). La interfaz vive en assets/ y nunca
 * carga nada de internet. Los datos se guardan cifrados (AES-GCM, clave en el Android Keystore).
 */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private var pendingImg = ""
    private var pendingEvFolder = ""
    @Volatile private var codeMode = false
    private val dataFile by lazy { File(filesDir, "finance.enc") }
    private val lockPrefs by lazy { getSharedPreferences("finance_lock", Context.MODE_PRIVATE) }
    private var pausedAt = 0L
    private var pendingPassword: String? = null
    private var printView: WebView? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        applySecureFlag()
        // Anti-manipulación / anti-copia: si el APK fue repackado y firmado con otra clave,
        // o viene marcado como depurable (señal de reempaquetado), no se abre.
        if (!BuildConfig.DEBUG && EXPECTED_SIG.isNotEmpty() && (!signatureOk() || isDebuggableBuild())) { showTampered(); return }
        web = WebView(this)
        setContentView(web)
        // Algunos modelos dibujan la app debajo de la barra de estado, de la barra de gestos o del teclado.
        // Si el sistema entrega esos márgenes, la pantalla se corre para no quedar tapada; si no, no cambia nada.
        if (android.os.Build.VERSION.SDK_INT >= 30) web.setOnApplyWindowInsetsListener { v, insets ->
            val b = insets.getInsets(android.view.WindowInsets.Type.systemBars() or android.view.WindowInsets.Type.displayCutout() or android.view.WindowInsets.Type.ime())
            v.setPadding(b.left, b.top, b.right, b.bottom)
            insets
        }
        web.settings.javaScriptEnabled = true
        web.settings.allowFileAccess = false
        web.settings.allowContentAccess = false
        // La letra grande del sistema desordenaba las pantallas; el tamaño se elige dentro de la app.
        web.settings.textZoom = 100
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) =
                !request.url.toString().startsWith("file:///android_asset/")
        }
        // Sin WebChromeClient, alert()/confirm()/prompt() del interfaz quedan mudos: los avisos no
        // se ven y confirm() siempre devuelve "cancelar" (rompería borrados y restaurar copia).
        // Aquí se muestran con diálogos nativos.
        web.webChromeClient = object : WebChromeClient() {
            override fun onJsAlert(view: WebView?, url: String?, message: String?, result: JsResult): Boolean {
                if (isFinishing || isDestroyed) { result.confirm(); return true }
                android.app.AlertDialog.Builder(this@MainActivity)
                    .setMessage(message ?: "")
                    .setPositiveButton("Aceptar") { _, _ -> result.confirm() }
                    .setOnCancelListener { result.confirm() }
                    .setCancelable(true).show()
                return true
            }
            override fun onJsConfirm(view: WebView?, url: String?, message: String?, result: JsResult): Boolean {
                if (isFinishing || isDestroyed) { result.cancel(); return true }
                android.app.AlertDialog.Builder(this@MainActivity)
                    .setMessage(message ?: "")
                    .setPositiveButton("Sí") { _, _ -> result.confirm() }
                    .setNegativeButton("No") { _, _ -> result.cancel() }
                    .setOnCancelListener { result.cancel() }
                    .setCancelable(true).show()
                return true
            }
            override fun onJsPrompt(view: WebView?, url: String?, message: String?, defaultValue: String?, result: JsPromptResult): Boolean {
                if (isFinishing || isDestroyed) { result.cancel(); return true }
                val input = EditText(this@MainActivity)
                input.setText(defaultValue ?: "")
                android.app.AlertDialog.Builder(this@MainActivity)
                    .setMessage(message ?: "")
                    .setView(input)
                    .setPositiveButton("Aceptar") { _, _ -> result.confirm(input.text.toString()) }
                    .setNegativeButton("Cancelar") { _, _ -> result.cancel() }
                    .setOnCancelListener { result.cancel() }
                    .setCancelable(true).show()
                return true
            }
        }
        web.addJavascriptInterface(Bridge(), "FinanceNative")
        web.loadUrl("file:///android_asset/index.html")
    }

    override fun onPause() { super.onPause(); pausedAt = SystemClock.elapsedRealtime() }

    override fun onResume() {
        super.onResume()
        if (!this::web.isInitialized) return
        if (pausedAt != 0L && hasPin() && SystemClock.elapsedRealtime() - pausedAt > 60_000)
            web.evaluateJavascript("window.financeLock&&window.financeLock()", null)
        web.evaluateJavascript("window.financeResume&&window.financeResume()", null)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (!this::web.isInitialized) { finish(); return }
        web.evaluateJavascript("window.financeBack?window.financeBack():false") { handled ->
            if (handled != "true") finish()
        }
    }

    private fun isDebuggableBuild(): Boolean =
        (applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0

    private fun signatureOk(): Boolean = runCatching {
        val sigs = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            packageManager.getPackageInfo(packageName, PackageManager.GET_SIGNING_CERTIFICATES).signingInfo?.apkContentsSigners
        } else {
            @Suppress("DEPRECATION")
            packageManager.getPackageInfo(packageName, PackageManager.GET_SIGNATURES).signatures
        } ?: return@runCatching false
        val md = java.security.MessageDigest.getInstance("SHA-256")
        sigs.any { hex(md.digest(it.toByteArray())).equals(EXPECTED_SIG, true) }
    }.getOrDefault(false)

    private fun showTampered() {
        setContentView(android.widget.TextView(this).apply {
            text = "Esta copia de Finance Mobile no es original y no puede abrirse.\n\nInstálala solo desde quien te la entregó."
            textSize = 18f
            setPadding(70, 220, 70, 70)
        })
    }

    private fun hasPin() = lockPrefs.contains("hash")

    private fun applySecureFlag() {
        if (hasPin()) window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        else window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }

    private fun evBase(): File = File(Environment.getExternalStorageDirectory(), "EGIDA/Evidencias")
    private fun safeName(s: String): String = s.replace(Regex("[^\\p{L}\\p{N} _-]"), "").trim().take(60).ifBlank { "Carpeta" }
    private fun evDone(ok: Boolean) { runOnUiThread { web.evaluateJavascript("window.egidaEv&&window.egidaEv($ok)", null) } }

    private fun hex(bytes: ByteArray) = bytes.joinToString("") { "%02x".format(it) }
    private fun unhex(s: String) = ByteArray(s.length / 2) { s.substring(it * 2, it * 2 + 2).toInt(16).toByte() }

    private fun pinHash(pin: String, salt: ByteArray): String {
        val spec = PBEKeySpec(pin.toCharArray(), salt, 60_000, 256)
        return hex(SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded)
    }

    private fun dataKey(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(KEY_ALIAS, null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256).build()
        )
        return generator.generateKey()
    }

    inner class Bridge {
        @JavascriptInterface
        @Synchronized
        fun load(): String = runCatching {
            if (!dataFile.isFile) return ""
            val bytes = dataFile.readBytes()
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, dataKey(), GCMParameterSpec(128, bytes, 0, 12))
            String(cipher.doFinal(bytes, 12, bytes.size - 12), Charsets.UTF_8)
        }.getOrDefault("")

        @JavascriptInterface
        @Synchronized
        fun save(json: String) {
            runCatching {
                val cipher = Cipher.getInstance("AES/GCM/NoPadding")
                cipher.init(Cipher.ENCRYPT_MODE, dataKey())
                // Escritura atómica: un corte de energía no deja el archivo a medias.
                val tmp = File(filesDir, "finance.enc.tmp")
                tmp.writeBytes(cipher.iv + cipher.doFinal(json.toByteArray(Charsets.UTF_8)))
                if (!tmp.renameTo(dataFile)) { dataFile.writeBytes(tmp.readBytes()); tmp.delete() }
            }
        }

        @JavascriptInterface
        fun dial(number: String) {
            val clean = number.filter { it.isDigit() || it == '+' }
            if (clean.isEmpty()) return
            runOnUiThread { runCatching { startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$clean"))) } }
        }

        @JavascriptInterface
        fun share(text: String) {
            val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
            runOnUiThread { runCatching { startActivity(Intent.createChooser(send, "Compartir")) } }
        }

        /** Solo abre WhatsApp con el mensaje listo; la persona decide si lo envía. */
        @JavascriptInterface
        fun open(url: String) {
            if (!url.startsWith("https://wa.me/")) return
            runOnUiThread { runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) } }
        }

        @JavascriptInterface
        fun copy(text: String) {
            runOnUiThread {
                val cm = getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
                cm.setPrimaryClip(android.content.ClipData.newPlainText("Finance", text))
            }
        }

        /** Lee un archivo de texto empacado en la app (contenido PIAR, índices). Solo md/json/txt. */
        @JavascriptInterface
        fun asset(path: String): String = runCatching {
            val clean = path.trim().removePrefix("/")
            if (clean.contains("..") || !(clean.endsWith(".md") || clean.endsWith(".json") || clean.endsWith(".txt"))) return ""
            // Si hay contenido descargado por "Buscar actualizaciones", tiene prioridad sobre el de fábrica.
            // Si por cualquier motivo no se puede leer, se cae de vuelta al contenido de fábrica (no rompe nada).
            val ovrBase = File(Environment.getExternalStorageDirectory(), "EGIDA/Actualizaciones")
            val ovr = File(ovrBase, clean)
            val fromOvr = runCatching {
                if (ovr.isFile && ovr.canonicalPath.startsWith(ovrBase.canonicalPath)) ovr.readText(Charsets.UTF_8) else null
            }.getOrNull()
            if (!fromOvr.isNullOrEmpty()) return fromOvr
            assets.open(clean).bufferedReader(Charsets.UTF_8).use { it.readText() }
        }.getOrDefault("")

        /** Crea la carpeta Égida y sus subcarpetas (Módulos/Documentos/Planillas/Evidencias/Copias) con un LEEME.
         *  Devuelve {path, ok}: el profesor deja ahí sus archivos y la app los carga desde esas carpetas. */
        @JavascriptInterface
        fun egSetup(): String = runCatching {
            val root = File(Environment.getExternalStorageDirectory(), "EGIDA").apply { mkdirs() }
            // Nombres reales que la app usa (no romper), con rótulo claro para el profesor.
            val subs = listOf(
                "Modulos" to "Paquetes de clase (.zip o .egz) para importar.",
                "Documentos" to "Documentos del colegio y del MEN (PDF, Word…).",
                "Notas" to "Tus planillas de notas (Excel/CSV).",
                "Evidencias" to "Fotos de evidencias, por grupo.",
                "Copias" to "Copias de seguridad (.ebk) de tu información."
            )
            subs.forEach { (name, _) -> File(root, name).mkdirs() }
            val readme = File(root, "LEEME.txt")
            if (!readme.exists()) readme.writeText(
                "CARPETA ÉGIDA\r\n\r\n" +
                "Conecta el teléfono al computador y deja tus archivos en la subcarpeta que corresponde:\r\n" +
                subs.joinToString("\r\n") { "  • ${it.first}: ${it.second}" } +
                "\r\n\r\nLuego abre Égida y usa Importar / Buscar actualizaciones; la app los encuentra aquí.\r\n"
            )
            runCatching { android.media.MediaScannerConnection.scanFile(this@MainActivity, arrayOf(readme.absolutePath), null, null) }
            org.json.JSONObject().put("ok", true).put("path", root.absolutePath).toString()
        }.getOrDefault(org.json.JSONObject().put("ok", false).put("path", "").toString())

        // ----- Evidencias: carpetas reales y visibles + foto directa a la carpeta -----
        @JavascriptInterface
        fun evDir(): String = runCatching { evBase().absolutePath }.getOrDefault("")

        @JavascriptInterface
        fun evCreateFolder(name: String): Boolean = runCatching {
            val f = File(evBase(), safeName(name)); f.mkdirs() || f.isDirectory
        }.getOrDefault(false)

        @JavascriptInterface
        fun evFolders(): String = runCatching {
            val arr = org.json.JSONArray()
            evBase().listFiles()?.filter { it.isDirectory }?.sortedBy { it.name.lowercase() }?.forEach { d ->
                val n = d.listFiles()?.count { it.isFile && it.name.endsWith(".jpg", true) } ?: 0
                arr.put(org.json.JSONObject().put("name", d.name).put("count", n))
            }
            arr.toString()
        }.getOrDefault("[]")

        /** Toma una foto con la cámara del teléfono y la guarda directo en la carpeta de evidencias. */
        @JavascriptInterface
        fun evCapture(name: String) {
            val folder = File(evBase(), safeName(name)); folder.mkdirs()
            pendingEvFolder = folder.absolutePath
            val uri = Uri.parse("content://$packageName.photo/ev")
            val intent = Intent(android.provider.MediaStore.ACTION_IMAGE_CAPTURE)
                .putExtra(android.provider.MediaStore.EXTRA_OUTPUT, uri)
                .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                .also { it.clipData = android.content.ClipData.newRawUri("ev", uri) }
            runOnUiThread { runCatching { startActivityForResult(intent, REQ_EV) }.onFailure { evDone(false) } }
        }

        // ----- Biblioteca MEN: lista los PDF que el docente copió al teléfono y los abre -----
        @JavascriptInterface
        fun libTree(): String = runCatching {
            val base = File(Environment.getExternalStorageDirectory(), "EGIDA/Biblioteca")
            val groups = LinkedHashMap<String, org.json.JSONArray>()
            base.walkTopDown().filter { it.isFile && it.name.endsWith(".pdf", true) }
                .sortedBy { it.absolutePath.lowercase() }.forEach { f ->
                    val g = (f.parentFile?.name ?: "General").replace('_', ' ')
                    groups.getOrPut(g) { org.json.JSONArray() }
                        .put(org.json.JSONObject().put("t", f.nameWithoutExtension.replace('_', ' ')).put("p", f.absolutePath))
                }
            val arr = org.json.JSONArray()
            groups.forEach { (k, v) -> arr.put(org.json.JSONObject().put("name", k).put("pdfs", v)) }
            arr.toString()
        }.getOrDefault("[]")

        /** Copia el PDF a caché y lo abre con el lector de PDF del teléfono. */
        @JavascriptInterface
        fun openDoc(path: String): Boolean = runCatching {
            val src = File(path); require(src.isFile && src.name.endsWith(".pdf", true))
            src.copyTo(File(cacheDir, "view.pdf"), overwrite = true)
            val uri = Uri.parse("content://$packageName.photo/pdf")
            val i = Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/pdf")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            runOnUiThread { runCatching { startActivity(i) }.onFailure { web.evaluateJavascript("window.egidaPdf&&window.egidaPdf(false)", null) } }
            true
        }.getOrDefault(false)

        /** Módulos sueltos que el docente copió a EGIDA/Modulos (carpeta con modulo.json o archivo .json). */
        @JavascriptInterface
        fun modFolder(): String = runCatching {
            val base = File(Environment.getExternalStorageDirectory(), "EGIDA/Modulos")
            val arr = org.json.JSONArray()
            base.listFiles()?.sortedBy { it.name.lowercase() }?.forEach { f ->
                val jf = when {
                    f.isFile && f.name.endsWith(".json", true) -> f
                    f.isDirectory -> File(f, "modulo.json").takeIf { it.isFile }
                    else -> null
                }
                if (jf != null) runCatching { arr.put(org.json.JSONObject(jf.readText())) }
            }
            arr.toString()
        }.getOrDefault("[]")

        @JavascriptInterface
        fun hasPin(): Boolean = this@MainActivity.hasPin()

        @JavascriptInterface
        fun setPin(pin: String) {
            if (pin.length < 4 || !pin.all { it.isDigit() }) return
            val salt = ByteArray(16).also { SecureRandom().nextBytes(it) }
            lockPrefs.edit().putString("salt", hex(salt)).putString("hash", pinHash(pin, salt)).apply()
            runOnUiThread { applySecureFlag() }
        }

        @JavascriptInterface
        fun checkPin(pin: String): Boolean {
            val salt = lockPrefs.getString("salt", null) ?: return false
            return pinHash(pin, unhex(salt)) == lockPrefs.getString("hash", null)
        }

        @JavascriptInterface
        fun clearPin() {
            lockPrefs.edit().clear().apply()
            runOnUiThread { applySecureFlag() }
        }

        /** Código de recuperación del PIN: se muestra una sola vez y solo se guarda su huella. */
        @JavascriptInterface
        fun newRecovery(): String {
            val rnd = SecureRandom()
            val code = (1..12).map { RECOVERY_ALPHABET[rnd.nextInt(RECOVERY_ALPHABET.length)] }.joinToString("")
            val salt = ByteArray(16).also { rnd.nextBytes(it) }
            lockPrefs.edit().putString("rsalt", hex(salt)).putString("rhash", pinHash(code, salt)).apply()
            return code.chunked(4).joinToString("-")
        }

        @JavascriptInterface
        fun resetPin(code: String, pin: String): Boolean {
            val salt = lockPrefs.getString("rsalt", null) ?: return false
            val clean = code.uppercase().filter { it in RECOVERY_ALPHABET }
            if (clean.length != 12 || pin.length < 4 || !pin.all { it.isDigit() }) return false
            if (pinHash(clean, unhex(salt)) != lockPrefs.getString("rhash", null)) return false
            lockPrefs.edit().remove("rsalt").remove("rhash").apply()
            setPin(pin)
            return true
        }

        private fun answerNorm(a: String) = java.text.Normalizer.normalize(a.lowercase(), java.text.Normalizer.Form.NFD).filter { it.isLetterOrDigit() }

        /** Recuperación elegida por la persona: una pregunta secreta. Solo se guarda la huella de la respuesta. */
        @JavascriptInterface
        fun setRecoveryAnswer(question: String, answer: String): Boolean {
            val a = answerNorm(answer)
            if (a.length < 3 || question.isBlank() || !this@MainActivity.hasPin()) return false
            val salt = ByteArray(16).also { SecureRandom().nextBytes(it) }
            lockPrefs.edit().putString("qtext", question.take(120)).putString("qsalt", hex(salt)).putString("qhash", pinHash(a, salt)).remove("qfail").remove("qwait").apply()
            return true
        }

        @JavascriptInterface
        fun recoveryQuestion(): String = lockPrefs.getString("qtext", "") ?: ""

        /** Minutos que faltan para volver a intentar tras 5 respuestas malas. */
        @JavascriptInterface
        fun recoveryWait(): Int {
            val left = lockPrefs.getLong("qwait", 0L) - System.currentTimeMillis()
            return if (left > 0) ((left + 59_999) / 60_000).toInt() else 0
        }

        @JavascriptInterface
        fun resetPinAnswer(answer: String, pin: String): Boolean {
            val salt = lockPrefs.getString("qsalt", null) ?: return false
            if (recoveryWait() > 0 || pin.length < 4 || !pin.all { it.isDigit() }) return false
            if (pinHash(answerNorm(answer), unhex(salt)) != lockPrefs.getString("qhash", null)) {
                val fails = lockPrefs.getInt("qfail", 0) + 1
                val e = lockPrefs.edit().putInt("qfail", fails)
                if (fails >= 5) e.putInt("qfail", 0).putLong("qwait", System.currentTimeMillis() + 15 * 60_000L)
                e.apply()
                return false
            }
            lockPrefs.edit().remove("qfail").remove("qwait").apply()
            setPin(pin)
            return true
        }

        @JavascriptInterface
        fun lic(): String = License.statusJson(this@MainActivity)

        @JavascriptInterface
        fun tech(): Boolean = BuildConfig.IS_TECHNICIAN

        @JavascriptInterface
        fun activate(text: String): String = License.activate(this@MainActivity, text)

        @JavascriptInterface
        fun issue(request: String, plan: String, grados: String, colegio: String): String = License.issueJson(this@MainActivity, request, plan, grados, colegio)

        /** Solo Técnico: emite el entitlement EGIENT1 (llaves de los paquetes elegidos). pkgsJson = lista de ids de paquete. */
        @JavascriptInterface
        fun issueEnt(request: String, pkgsJson: String): String = License.issueEntJson(this@MainActivity, request, pkgsJson)

        /** ¿Este equipo puede abrir/mostrar el paquete pkg? (Técnico siempre puede, para demostrar.) */
        @JavascriptInterface
        fun canOpenPkg(pkg: String): Boolean = License.canOpen(this@MainActivity, pkg)

        /** Agenda de avisos de los próximos días; se muestra cada mañana aunque la app esté cerrada. */
        @JavascriptInterface
        fun setAlerts(json: String) {
            Alerts.store(this@MainActivity, json)
            Alerts.schedule(this@MainActivity)
            if (json.length > 2 && Build.VERSION.SDK_INT >= 33 &&
                checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
            ) runOnUiThread { requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 1) }
        }

        /** Abre la app de calendario (Google Calendar u otra) con un evento nuevo ya lleno; el usuario
         *  solo revisa y guarda. No pide permisos ni toca ninguna cuenta: funciona con el que tenga. */
        @JavascriptInterface
        fun calAdd(title: String, desc: String, dateIso: String) {
            runOnUiThread {
                runCatching {
                    val begin = java.time.LocalDate.parse(dateIso).atTime(7, 0)
                        .atZone(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli()
                    val intent = Intent(Intent.ACTION_INSERT)
                        .setData(android.provider.CalendarContract.Events.CONTENT_URI)
                        .putExtra(android.provider.CalendarContract.Events.TITLE, title.take(200))
                        .putExtra(android.provider.CalendarContract.Events.DESCRIPTION, desc.take(1000))
                        .putExtra(android.provider.CalendarContract.EXTRA_EVENT_BEGIN_TIME, begin)
                        .putExtra(android.provider.CalendarContract.EXTRA_EVENT_END_TIME, begin + 3_600_000L)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    startActivity(intent)
                }.onFailure {
                    android.widget.Toast.makeText(this@MainActivity, "No hay una app de calendario instalada.", android.widget.Toast.LENGTH_SHORT).show()
                }
            }
        }

        /** Carta o logo: elegir la imagen de la galería; queda guardada dentro de la app. */
        @JavascriptInterface
        fun pickImage(kind: String) {
            if (kind !in Images.KINDS) return
            pendingImg = kind
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*")
            runOnUiThread { runCatching { startActivityForResult(intent, REQ_IMG) }.onFailure { imgDone(kind, false) } }
        }

        @JavascriptInterface
        fun imgData(kind: String): String = Images.data(this@MainActivity, kind)

        @JavascriptInterface
        fun imgDel(kind: String) = Images.delete(this@MainActivity, kind)

        /** Abre WhatsApp con la imagen y el texto listos; la persona elige a quién y lo envía. */
        @JavascriptInterface
        fun shareImage(kind: String, text: String) {
            if (kind !in Images.KINDS || !Images.file(this@MainActivity, kind).exists()) return
            val uri = Uri.parse("content://$packageName.photo/$kind")
            fun send(pkg: String?) = Intent(Intent.ACTION_SEND).setType("image/jpeg").putExtra(Intent.EXTRA_STREAM, uri).putExtra(Intent.EXTRA_TEXT, text)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                .also { it.clipData = android.content.ClipData.newRawUri(kind, uri); if (pkg != null) it.setPackage(pkg) }
            runOnUiThread {
                for (p in listOf("com.whatsapp", "com.whatsapp.w4b")) if (runCatching { startActivity(send(p)) }.isSuccess) return@runOnUiThread
                runCatching { startActivity(Intent.createChooser(send(null), "Enviar").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)) }
            }
        }

        /** Código de barras: toma una foto del código y devuelve el número a la interfaz. */
        @JavascriptInterface
        fun scanCode() { codeMode = true; scan("camera") }

        /** Lector OCR: toma una foto (o elige una imagen) y devuelve sus renglones a la interfaz. */
        @JavascriptInterface
        fun scan(source: String) {
            val intent = if (source == "camera") {
                val uri = Uri.parse("content://$packageName.photo/ocr")
                Intent(android.provider.MediaStore.ACTION_IMAGE_CAPTURE).putExtra(android.provider.MediaStore.EXTRA_OUTPUT, uri)
                    .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    .also { it.clipData = android.content.ClipData.newRawUri("ocr", uri) }
            } else Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*")
            runOnUiThread { runCatching { startActivityForResult(intent, if (source == "camera") REQ_PHOTO else REQ_PICK) }.onFailure { ocrDone(null) } }
        }

        /** Recibo imprimible: abre la impresión de Android (impresora o "Guardar como PDF"). */
        /** Impresora de tirilla: lista de aparatos Bluetooth emparejados (pide el permiso la primera vez). */
        @JavascriptInterface
        fun btList(): String {
            if (!Printer.granted(this@MainActivity)) {
                runOnUiThread { requestPermissions(arrayOf(android.Manifest.permission.BLUETOOTH_CONNECT), 2) }
                return "{\"perm\":true}"
            }
            return Printer.list(this@MainActivity)
        }

        /** Imprime en segundo plano y avisa a la pantalla con window.financeBt(ok, mensaje). */
        @JavascriptInterface
        fun btPrint(address: String, text: String, cols: Int) {
            Thread {
                val err = if (!Printer.granted(this@MainActivity)) "Falta el permiso de Bluetooth: elige la impresora en Ajustes."
                    else Printer.print(this@MainActivity, address, text, cols)
                runOnUiThread { web.evaluateJavascript("window.financeBt(" + (err == null) + "," + org.json.JSONObject.quote(err ?: "") + ")", null) }
            }.start()
        }

        @JavascriptInterface
        fun print(html: String, title: String) {
            runOnUiThread {
                runCatching {
                    val w = WebView(this@MainActivity)
                    w.settings.javaScriptEnabled = false
                    w.webViewClient = object : WebViewClient() {
                        override fun onPageFinished(view: WebView, url: String?) {
                            val pm = getSystemService(Context.PRINT_SERVICE) as android.print.PrintManager
                            pm.print(title, view.createPrintDocumentAdapter(title), android.print.PrintAttributes.Builder().build())
                            printView = null
                        }
                    }
                    printView = w
                    w.loadDataWithBaseURL(null, html, "text/html", "utf-8", null)
                }
            }
        }

        /** La barra de estado toma el color del tema elegido. */
        @JavascriptInterface
        fun bar(hex: String, darkIcons: Boolean) {
            runOnUiThread { runCatching {
                window.statusBarColor = android.graphics.Color.parseColor(hex)
                window.navigationBarColor = android.graphics.Color.parseColor(hex)
                @Suppress("DEPRECATION")
                window.decorView.systemUiVisibility = if (darkIcons) android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR else 0
            } }
        }

        // ----- Carpeta «Finance» del teléfono -----
        @JavascriptInterface
        fun inboxState(): String = if (Inbox.granted(this@MainActivity)) "ok" else "need"

        @JavascriptInterface
        fun inboxAsk() {
            runOnUiThread {
                if (android.os.Build.VERSION.SDK_INT >= 30) {
                    runCatching { startActivity(Intent(android.provider.Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, android.net.Uri.parse("package:$packageName"))) }
                        .onFailure { runCatching { startActivity(Intent(android.provider.Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION)) } }
                } else requestPermissions(arrayOf(android.Manifest.permission.WRITE_EXTERNAL_STORAGE), 3)
            }
        }

        @JavascriptInterface
        fun inboxList(): String = Inbox.list(this@MainActivity)

        @JavascriptInterface
        fun inboxOpen(name: String) {
            Thread {
                val bytes = Inbox.read(this@MainActivity, name)
                sheetDone(name, bytes?.let { android.util.Base64.encodeToString(it, android.util.Base64.NO_WRAP) })
            }.start()
        }

        @JavascriptInterface
        fun inboxDone(name: String) = Inbox.done(this@MainActivity, name)

        @JavascriptInterface
        fun inboxDir(): String = Inbox.DIR

        /** Reporte del vendedor: un archivo CSV que se abre en Excel. La persona elige a quién enviarlo. */
        @JavascriptInterface
        fun shareFile(name: String, content: String, text: String) {
            val safe = name.replace(Regex("[^A-Za-z0-9_.\\- ]"), "_").take(80)
            if (!safe.endsWith(".csv") || content.length > 3_000_000) return
            val dir = java.io.File(cacheDir, "reportes").apply { mkdirs() }
            dir.listFiles()?.forEach { it.delete() }
            java.io.File(dir, safe).writeBytes(byteArrayOf(0xEF.toByte(), 0xBB.toByte(), 0xBF.toByte()) + content.toByteArray())
            val uri = Uri.parse("content://$packageName.photo/rep/" + Uri.encode(safe))
            val send = Intent(Intent.ACTION_SEND).setType("text/csv").putExtra(Intent.EXTRA_STREAM, uri).putExtra(Intent.EXTRA_TEXT, text)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION).also { it.clipData = android.content.ClipData.newRawUri(safe, uri) }
            runOnUiThread { runCatching { startActivity(Intent.createChooser(send, "Enviar reporte").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)) } }
        }

        @JavascriptInterface
        fun inboxFind(): String = Inbox.find(this@MainActivity)

        @JavascriptInterface
        fun inboxOpenPath(rel: String) {
            Thread {
                val bytes = Inbox.readPath(this@MainActivity, rel)
                sheetDone(rel.substringAfterLast('/'), bytes?.let { android.util.Base64.encodeToString(it, android.util.Base64.NO_WRAP) })
            }.start()
        }

        /** Abre el selector de archivos para traer un Excel (.xlsx) o CSV; el contenido se entrega a la interfaz. */
        @JavascriptInterface
        fun pickSheet() {
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                .putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.ms-excel", "text/csv", "text/comma-separated-values", "text/plain"))
            runOnUiThread { runCatching { startActivityForResult(intent, REQ_SHEET) }.onFailure { sheetDone("", null) } }
        }

        // ----- Copia cifrada con contraseña: el selector de Android deja guardarla en Drive -----
        @JavascriptInterface
        fun exportBackup(password: String) {
            if (password.length < 6) return
            pendingPassword = password
            val name = "Egida_copia_" + java.time.LocalDate.now() + ".dhegida"
            val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, name)
                .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
            runOnUiThread { runCatching { startActivityForResult(intent, REQ_EXPORT) }.onFailure { backupDone("export", false) } }
        }

        /** Copia automática: vuelve a escribir, sin preguntar, el mismo archivo que el usuario eligió la última vez. */
        @JavascriptInterface
        fun autoBackup(password: String) {
            val saved = getSharedPreferences("finance", MODE_PRIVATE).getString("bkUri", null)
            if (saved == null || password.length < 6) { autoDone(false); return }
            Thread { autoDone(runCatching { writeBackup(android.net.Uri.parse(saved), password) }.isSuccess) }.start()
        }

        @JavascriptInterface
        fun importBackup(password: String) {
            pendingPassword = password
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
            runOnUiThread { runCatching { startActivityForResult(intent, REQ_IMPORT) }.onFailure { backupDone("import", false) } }
        }

        /** Abre el selector para elegir un paquete .zip de módulos; la app lo descomprime en EGIDA/Modulos. */
        @JavascriptInterface
        fun pickZip() {
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                .putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/zip", "application/octet-stream", "application/x-zip-compressed"))
            runOnUiThread { runCatching { startActivityForResult(intent, REQ_ZIP) }.onFailure { zipDone(-1) } }
        }

        // ----- Actualizaciones de contenido (canal propio): descarga version.json y paquetes .zip -----
        /** Descarga el manifiesto version.json del repositorio oficial y lo devuelve a la app. */
        @JavascriptInterface
        fun updCheck() {
            Thread {
                val body = netGet(CONTENIDO_URL)
                runOnUiThread { web.evaluateJavascript("window.egidaUpd&&window.egidaUpd('check'," + org.json.JSONObject.quote(body) + ")", null) }
            }.start()
        }
        /** Baja el catálogo de paquetes cifrados (index.json) del repo oficial y lo devuelve por callback. */
        @JavascriptInterface
        fun catalog() {
            Thread {
                val body = netGet(CATALOGO_URL)
                runOnUiThread { web.evaluateJavascript("window.egidaCatalog&&window.egidaCatalog(" + org.json.JSONObject.quote(body) + ")", null) }
            }.start()
        }

        /** Revisa si hay una versión NUEVA de la app (manifiesto version.json del repo de la app). */
        @JavascriptInterface
        fun appUpd() {
            Thread {
                val body = netGet(APPVER_URL)
                runOnUiThread { web.evaluateJavascript("window.egidaAppUpd&&window.egidaAppUpd(" + org.json.JSONObject.quote(body) + ")", null) }
            }.start()
        }
        /** Versión instalada (versionName), para comparar con el manifiesto. */
        @JavascriptInterface
        fun appVer(): String = runCatching { packageManager.getPackageInfo(packageName, 0).versionName ?: "" }.getOrDefault("")
        /** Abre un enlace público (GitHub) en el navegador para descargar la actualización. */
        @JavascriptInterface
        fun openExt(url: String) {
            if (!okUrl(url)) return
            runOnUiThread { runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) } }
        }

        /** Ids de los paquetes que el equipo tiene autorizados por su entitlement (sin exponer las llaves). */
        @JavascriptInterface
        fun entKeys(): String = org.json.JSONArray(License.packageKeys(this@MainActivity).keys.toList()).toString()

        /** Demostrar un paquete: baja el .egz y lo descifra EN MEMORIA (sin instalar), para mostrarlo al comprador y quitarlo. */
        @JavascriptInterface
        fun pkgPreview(url: String) {
            Thread {
                val clear = runCatching {
                    if (!okUrl(url) || !url.substringBefore('?').endsWith(".egz", true)) return@runCatching null
                    val c = java.net.URL(url).openConnection() as javax.net.ssl.HttpsURLConnection
                    c.connectTimeout = 15000; c.readTimeout = 60000; c.setRequestProperty("User-Agent", "Egida")
                    try {
                        if (c.responseCode != 200) return@runCatching null
                        val buf = java.io.ByteArrayOutputStream(); val chunk = ByteArray(65536)
                        java.io.BufferedInputStream(c.inputStream).use { ins ->
                            var r = ins.read(chunk); while (r >= 0) { buf.write(chunk, 0, r); if (buf.size() > 60_000_000) return@runCatching null; r = ins.read(chunk) }
                        }
                        License.decryptEgz(this@MainActivity, buf.toString("UTF-8"))
                    } finally { c.disconnect() }
                }.getOrNull()
                runOnUiThread { web.evaluateJavascript("window.egidaPkg&&window.egidaPkg(" + org.json.JSONObject.quote(clear ?: "") + ")", null) }
            }.start()
        }

        /** Base del repo para que la app arme URLs absolutas de los .egz (raw.githubusercontent, CORS *). */
        @JavascriptInterface
        fun contentBase(): String = CONTENT_BASE

        /** Solo Técnico: contador de descargas (GitHub Releases API, sin servidores). Devuelve {android, ios, total}. */
        @JavascriptInterface
        fun stats() {
            Thread {
                var android = 0L; var ios = 0L
                runCatching {
                    val rel = org.json.JSONArray(netGet("https://api.github.com/repos/dreamhell33/egida/releases"))
                    for (i in 0 until rel.length()) {
                        val assets = rel.getJSONObject(i).optJSONArray("assets") ?: continue
                        for (j in 0 until assets.length()) {
                            val a = assets.getJSONObject(j)
                            if (a.optString("name").endsWith(".apk", true)) android += a.optLong("download_count")
                        }
                    }
                }
                runCatching {
                    val rel = org.json.JSONArray(netGet("https://api.github.com/repos/dreamhell33/egida-contenido/releases"))
                    for (i in 0 until rel.length()) {
                        if (rel.getJSONObject(i).optString("tag_name") != "ios-counter") continue
                        val assets = rel.getJSONObject(i).optJSONArray("assets") ?: continue
                        for (j in 0 until assets.length()) {
                            val a = assets.getJSONObject(j)
                            if (a.optString("name") == "ping") ios += a.optLong("download_count")
                        }
                    }
                }
                val json = org.json.JSONObject().put("android", android).put("ios", ios).put("total", android + ios).toString()
                runOnUiThread { web.evaluateJavascript("window.egidaStats&&window.egidaStats(" + org.json.JSONObject.quote(json) + ")", null) }
            }.start()
        }

        /** Descarga un paquete .zip y lo aplica (módulos → EGIDA/Modulos; demás → EGIDA/Actualizaciones). */
        @JavascriptInterface
        fun updApply(destino: String, url: String) {
            Thread {
                val n = runCatching { applyUpdate(destino, url) }.getOrDefault(-1)
                runOnUiThread { web.evaluateJavascript("window.egidaUpd&&window.egidaUpd('apply'," + org.json.JSONObject.quote(destino + "|" + n) + ")", null) }
            }.start()
        }

        // ----- Mis planillas de notas: el profe trae su Excel; la app lo guarda y lo abre para editar en sitio -----
        @JavascriptInterface
        fun notasImport() {
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                .putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.ms-excel", "text/csv", "text/comma-separated-values"))
            runOnUiThread { runCatching { startActivityForResult(intent, REQ_NOTA) }.onFailure { notasDone(-1) } }
        }

        @JavascriptInterface
        fun notasList(): String = runCatching {
            val arr = org.json.JSONArray()
            notasBase().listFiles()?.filter { it.isFile && it.name.matches(Regex(".*\\.(xlsx|xls|csv)$", RegexOption.IGNORE_CASE)) }
                ?.sortedByDescending { it.lastModified() }?.forEach { f ->
                    arr.put(org.json.JSONObject().put("name", f.name).put("size", f.length()).put("modified", f.lastModified()))
                }
            arr.toString()
        }.getOrDefault("[]")

        /** Abre la planilla con la app de hojas de cálculo instalada, con permiso de escritura para guardar en el mismo archivo. */
        @JavascriptInterface
        fun notasOpen(name: String): Boolean = runCatching {
            val f = File(notasBase(), File(name).name); require(f.isFile)
            val mime = when { name.endsWith(".xlsx", true) -> "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"; name.endsWith(".xls", true) -> "application/vnd.ms-excel"; else -> "text/csv" }
            val uri = Uri.parse("content://$packageName.photo/nota/" + Uri.encode(f.name))
            val flags = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK
            val edit = Intent(Intent.ACTION_EDIT).setDataAndType(uri, mime).addFlags(flags)
            val view = Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime).addFlags(flags)
            runOnUiThread {
                // 1) Editor/visor instalado (preferimos editar para que guarde en el mismo archivo).
                val target = if (edit.resolveActivity(packageManager) != null) edit
                             else if (view.resolveActivity(packageManager) != null) view else null
                if (target != null) {
                    val chooser = Intent.createChooser(target, "Abrir planilla").addFlags(flags)
                    if (target === edit) chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(view))
                    runCatching { startActivity(chooser) }.onFailure { shareFileUri(uri, mime, "Abrir planilla") { notasDone(-2) } }
                } else {
                    // 2) Sin app de hojas de cálculo: no se queda muerto, ofrece enviarla a una app que sí la abra.
                    shareFileUri(uri, mime, "Abrir planilla") { notasDone(-2) }
                }
            }
            true
        }.getOrDefault(false)

        /** Guarda una copia de respaldo con fecha, por si el editor daña el archivo. */
        @JavascriptInterface
        fun notasBackup(name: String): Boolean = runCatching {
            val f = File(notasBase(), File(name).name); require(f.isFile)
            val dir = File(notasBase(), "Copias").apply { mkdirs() }
            val stamp = java.text.SimpleDateFormat("yyyyMMdd_HHmmss", java.util.Locale.US).format(java.util.Date())
            f.copyTo(File(dir, f.nameWithoutExtension + "_" + stamp + "." + f.extension), overwrite = true); true
        }.getOrDefault(false)

        @JavascriptInterface
        fun notasDelete(name: String): Boolean = runCatching { File(notasBase(), File(name).name).delete() }.getOrDefault(false)

        // ---- Documentos institucionales (PEI, manual de convivencia, SIEE, formatos) ----
        fun docsImport() {
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                .putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/pdf", "application/msword",
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.ms-excel",
                    "text/plain", "text/csv", "image/*"))
            runOnUiThread { runCatching { startActivityForResult(intent, REQ_DOC) }.onFailure { docsDone(-1) } }
        }

        fun docsList(): String = runCatching {
            val arr = org.json.JSONArray()
            docsBase().listFiles()?.filter { it.isFile && it.name.matches(Regex(".*\\.(pdf|docx?|xlsx?|csv|txt|png|jpe?g)$", RegexOption.IGNORE_CASE)) }
                ?.sortedByDescending { it.lastModified() }?.forEach { f ->
                    arr.put(org.json.JSONObject().put("name", f.name).put("size", f.length()).put("modified", f.lastModified()))
                }
            arr.toString()
        }.getOrDefault("[]")

        fun docsOpen(name: String): Boolean = runCatching {
            val f = File(docsBase(), File(name).name); require(f.isFile)
            val uri = Uri.parse("content://$packageName.photo/doc/" + Uri.encode(f.name))
            val mime = contentResolver.getType(uri) ?: "*/*"
            openOrShare(uri, mime, "Abrir documento") { docsDone(-2) }
            true
        }.getOrDefault(false)

        fun docsDelete(name: String): Boolean = runCatching { File(docsBase(), File(name).name).delete() }.getOrDefault(false)
    }

    private fun docsBase(): File = File(Environment.getExternalStorageDirectory(), "EGIDA/Documentos").apply { mkdirs() }

    /** Abre el archivo con un lector instalado en el teléfono; si ninguno lo maneja, no se queda muerto: ofrece enviarlo a una app que sí lo abra (Drive, WhatsApp, Archivos…). */
    private fun openOrShare(uri: Uri, mime: String, title: String, onFail: () -> Unit) {
        val flags = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK
        val view = Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime).addFlags(flags)
        runOnUiThread {
            if (view.resolveActivity(packageManager) != null) {
                runCatching { startActivity(Intent.createChooser(view, title).addFlags(flags)) }
                    .onFailure { shareFileUri(uri, mime, title, onFail) }
            } else shareFileUri(uri, mime, title, onFail)
        }
    }

    /** Último recurso: el menú de compartir de Android deja abrir o guardar el archivo donde el usuario quiera. */
    private fun shareFileUri(uri: Uri, mime: String, title: String, onFail: () -> Unit) {
        val flags = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK
        val send = Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri)
            .addFlags(flags).also { it.clipData = android.content.ClipData.newRawUri(title, uri) }
        runCatching { startActivity(Intent.createChooser(send, title).addFlags(flags)) }.onFailure { onFail() }
    }

    private fun docsDone(n: Int) {
        runOnUiThread { web.evaluateJavascript("window.egidaDocs&&window.egidaDocs($n)", null) }
    }

    private fun notasBase(): File = File(Environment.getExternalStorageDirectory(), "EGIDA/Notas").apply { mkdirs() }

    private fun notasDone(n: Int) {
        runOnUiThread { web.evaluateJavascript("window.egidaNotas&&window.egidaNotas($n)", null) }
    }

    private fun zipDone(n: Int) {
        runOnUiThread { web.evaluateJavascript("window.egidaZip&&window.egidaZip($n)", null) }
    }

    /** Solo se aceptan descargas por HTTPS desde el repositorio oficial (GitHub). */
    private fun okUrl(url: String): Boolean {
        val u = runCatching { java.net.URL(url) }.getOrNull() ?: return false
        if (u.protocol != "https") return false
        val h = u.host.lowercase()
        return h == "raw.githubusercontent.com" || h.endsWith(".githubusercontent.com") || h == "github.com" || h.endsWith(".github.io") || h == "api.github.com"
    }

    /** GET de texto (version.json). Devuelve "" si falla o es demasiado grande. */
    private fun netGet(url: String): String = runCatching {
        if (!okUrl(url)) return ""
        val c = java.net.URL(url).openConnection() as javax.net.ssl.HttpsURLConnection
        c.connectTimeout = 15000; c.readTimeout = 20000; c.requestMethod = "GET"
        c.setRequestProperty("User-Agent", "Egida")
        try {
            if (c.responseCode != 200) return ""
            val bytes = c.inputStream.use { it.readBytes() }
            if (bytes.size > 2_000_000) "" else String(bytes, Charsets.UTF_8)
        } finally { c.disconnect() }
    }.getOrDefault("")

    /** Descarga y descomprime un paquete. modulos → .json a EGIDA/Modulos; resto → rutas en EGIDA/Actualizaciones. */
    private fun applyUpdate(destinoRaw: String, urlRaw: String): Int {
        val destino = destinoRaw
        // Acepta url absoluta o relativa (app.js platform-agnostic): si es relativa, la resuelve contra el repo.
        val url = if (urlRaw.startsWith("http", true)) urlRaw else CONTENT_BASE + urlRaw.trimStart('/')
        if (!okUrl(url)) return -1
        // Paquete cifrado .egz: se descarga y se descifra con la llave autorizada (no es un .zip).
        if (url.substringBefore('?').endsWith(".egz", true)) {
            val c = java.net.URL(url).openConnection() as javax.net.ssl.HttpsURLConnection
            c.connectTimeout = 15000; c.readTimeout = 60000; c.setRequestProperty("User-Agent", "Egida")
            return try {
                if (c.responseCode != 200) return -1
                val buf = java.io.ByteArrayOutputStream(); val chunk = ByteArray(65536)
                java.io.BufferedInputStream(c.inputStream).use { ins ->
                    var r = ins.read(chunk)
                    while (r >= 0) { buf.write(chunk, 0, r); if (buf.size() > 60_000_000) return -1; r = ins.read(chunk) }
                }
                installEgz(buf.toString("UTF-8"))
            } finally { c.disconnect() }
        }
        val modulos = destino == "modulos"
        val baseDir = File(Environment.getExternalStorageDirectory(), if (modulos) "EGIDA/Modulos" else "EGIDA/Actualizaciones").apply { mkdirs() }
        val baseCanon = baseDir.canonicalPath
        val c = java.net.URL(url).openConnection() as javax.net.ssl.HttpsURLConnection
        c.connectTimeout = 15000; c.readTimeout = 60000
        c.setRequestProperty("User-Agent", "Egida")
        var count = 0; var total = 0L
        try {
            if (c.responseCode != 200) return -1
            java.util.zip.ZipInputStream(java.io.BufferedInputStream(c.inputStream)).use { zis ->
                var e = zis.nextEntry
                while (e != null) {
                    val name = e.name.replace('\\', '/')
                    val leaf = name.substringAfterLast('/')
                    if (!e.isDirectory && !name.contains("..") && !name.startsWith("/") && !leaf.startsWith(".")) {
                        if (modulos) {
                            if (leaf.endsWith(".json", true)) {
                                val bytes = zis.readBytes(); total += bytes.size
                                if (total < 80_000_000 && bytes.size in 2..8_000_000 && runCatching { org.json.JSONObject(String(bytes, Charsets.UTF_8)) }.isSuccess) {
                                    File(baseDir, leaf).writeBytes(bytes); count++
                                }
                            }
                        } else {
                            val low = leaf.lowercase()
                            if (low.endsWith(".md") || low.endsWith(".json") || low.endsWith(".txt") || low.endsWith(".pdf")) {
                                val out = File(baseDir, name)
                                if (out.canonicalPath.startsWith(baseCanon)) {
                                    out.parentFile?.mkdirs()
                                    val bytes = zis.readBytes(); total += bytes.size
                                    if (total < 150_000_000 && bytes.size <= 12_000_000) { out.writeBytes(bytes); count++ }
                                }
                            }
                        }
                    }
                    zis.closeEntry(); e = zis.nextEntry
                }
            }
        } finally { c.disconnect() }
        return count
    }

    /** Instala un paquete cifrado .egz: lo descifra con la llave autorizada y escribe sus módulos en EGIDA/Modulos.
     *  Devuelve el número de módulos, o -2 si el paquete no está autorizado / no se pudo descifrar. */
    private fun installEgz(egzText: String): Int {
        val clear = License.decryptEgz(this, egzText) ?: return -2
        val mods = runCatching { org.json.JSONObject(clear).optJSONArray("modulos") }.getOrNull() ?: return -1
        val dest = File(Environment.getExternalStorageDirectory(), "EGIDA/Modulos").apply { mkdirs() }
        var count = 0
        for (i in 0 until mods.length()) {
            val m = mods.optJSONObject(i) ?: continue
            val id = m.optString("id").ifBlank { m.optString("gradoKey").ifBlank { "mod$i" } }
                .replace(Regex("[^A-Za-z0-9_\\-]"), "_").take(60).ifBlank { "mod$i" }
            val bytes = m.toString().toByteArray(Charsets.UTF_8)
            if (bytes.size in 2..8_000_000) { File(dest, "$id.json").writeBytes(bytes); count++ }
        }
        return count
    }

    /** Importa el archivo elegido: si es un paquete cifrado .egz lo descifra; si es un .zip plano, copia sus .json. */
    private fun importZip(uri: android.net.Uri) {
        val dest = File(Environment.getExternalStorageDirectory(), "EGIDA/Modulos").apply { mkdirs() }
        var count = 0
        contentResolver.openInputStream(uri)!!.use { raw ->
            val bin = java.io.BufferedInputStream(raw)
            bin.mark(8)
            val sig = ByteArray(2); val got = bin.read(sig); bin.reset()
            val isZip = got >= 2 && sig[0].toInt() == 'P'.code && sig[1].toInt() == 'K'.code
            if (!isZip) {   // paquete cifrado .egz (JSON)
                val text = bin.readBytes().toString(Charsets.UTF_8)
                zipDone(installEgz(text)); return
            }
            java.util.zip.ZipInputStream(bin).use { zis ->
                var e = zis.nextEntry
                while (e != null) {
                    val base = e.name.substringAfterLast('/').substringAfterLast('\\')
                    if (!e.isDirectory && base.endsWith(".json", true) && !base.startsWith(".")) {
                        val bytes = zis.readBytes()
                        if (bytes.size in 2..8_000_000 && runCatching { org.json.JSONObject(String(bytes, Charsets.UTF_8)) }.isSuccess) {
                            File(dest, base).writeBytes(bytes); count++
                        }
                    }
                    zis.closeEntry(); e = zis.nextEntry
                }
            }
        }
        zipDone(count)
    }

    private fun imgDone(kind: String, ok: Boolean) { runOnUiThread { web.evaluateJavascript("window.financeImg(" + org.json.JSONObject.quote(kind) + "," + ok + ")", null) } }

    private fun ocrDone(text: String?) {
        val arg = if (text == null) "null" else org.json.JSONObject.quote(text)
        runOnUiThread { web.evaluateJavascript("window.financeOcr&&window.financeOcr($arg)", null) }
    }

    private fun sheetDone(name: String, b64: String?) {
        val arg = if (b64 == null) "null" else "'$b64'"
        runOnUiThread { web.evaluateJavascript("window.financeFile&&window.financeFile(${org.json.JSONObject.quote(name)},$arg)", null) }
    }

    private fun backupDone(kind: String, ok: Boolean) {
        pendingPassword = null
        runOnUiThread { web.evaluateJavascript("window.financeBackup&&window.financeBackup('$kind',$ok)", null) }
    }

    private fun autoDone(ok: Boolean) {
        runOnUiThread { web.evaluateJavascript("window.financeBackup&&window.financeBackup('auto',$ok)", null) }
    }

    private fun writeBackup(uri: android.net.Uri, password: String) {
        val salt = ByteArray(16).also { SecureRandom().nextBytes(it) }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, backupKey(password, salt))
        // La copia lleva también la carta en imagen y el logo, para no tener que elegirlos otra vez en otro teléfono.
        val raw = Bridge().load()
        val full = runCatching {
            val o = org.json.JSONObject(raw); val im = org.json.JSONObject()
            for (k in Images.KINDS) { val f = Images.file(this, k); if (f.exists()) im.put(k, android.util.Base64.encodeToString(f.readBytes(), android.util.Base64.NO_WRAP)) }
            o.put("_img", im); o.toString()
        }.getOrDefault(raw)
        val body = cipher.doFinal(full.toByteArray(Charsets.UTF_8))
        contentResolver.openOutputStream(uri, "wt")!!.use { it.write(MAGIC + salt + cipher.iv + body) }
    }

    private fun backupKey(password: String, salt: ByteArray) = SecretKeySpec(
        SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
            .generateSecret(PBEKeySpec(password.toCharArray(), salt, 150_000, 256)).encoded, "AES")

    /** Formato: "DHFINBK1" + sal(16) + iv(12) + datos cifrados con AES-256-GCM. */
    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQ_EV) {
            val ok = resultCode == RESULT_OK && runCatching {
                val src = PhotoProvider.tempFile(this)
                require(src.isFile && src.length() > 0)
                val dir = File(pendingEvFolder); dir.mkdirs()
                val stamp = java.text.SimpleDateFormat("yyyyMMdd_HHmmss", java.util.Locale.US).format(java.util.Date())
                src.copyTo(File(dir, "EGIDA_$stamp.jpg"), overwrite = true)
                src.delete(); true
            }.getOrDefault(false)
            pendingEvFolder = ""
            evDone(ok); return
        }
        if (requestCode == REQ_IMG) {
            val u = data?.data; val kind = pendingImg
            if (resultCode != RESULT_OK || u == null) return
            Thread { imgDone(kind, Images.save(this, kind, u)) }.start()
            return
        }
        if (requestCode == REQ_PHOTO || requestCode == REQ_PICK) {
            if (codeMode) {
                codeMode = false
                if (resultCode == RESULT_OK) Thread { Ocr.barcode(this) { c -> runOnUiThread { web.evaluateJavascript("window.financeCode&&window.financeCode(" + (if (c == null) "null" else org.json.JSONObject.quote(c)) + ")", null) } } }.start()
                return
            }
            if (resultCode == RESULT_OK) Ocr.read(this, if (requestCode == REQ_PICK) data?.data else null) { ocrDone(it) }
            return
        }
        if (requestCode == REQ_SHEET) {
            val u = data?.data
            if (resultCode != RESULT_OK || u == null) return
            Thread {
                runCatching {
                    var name = "archivo"
                    contentResolver.query(u, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) name = c.getString(0) ?: name }
                    val bytes = contentResolver.openInputStream(u)!!.use { it.readBytes() }
                    require(bytes.size <= 6_000_000)
                    sheetDone(name, android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP))
                }.onFailure { sheetDone("", null) }
            }.start()
            return
        }
        if (requestCode == REQ_ZIP) {
            val u = data?.data
            if (resultCode != RESULT_OK || u == null) { zipDone(-1); return }
            Thread { runCatching { importZip(u) }.onFailure { zipDone(-1) } }.start()
            return
        }
        if (requestCode == REQ_NOTA) {
            val u = data?.data
            if (resultCode != RESULT_OK || u == null) { notasDone(-1); return }
            Thread {
                val ok = runCatching {
                    var name = "planilla.xlsx"
                    contentResolver.query(u, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) name = c.getString(0) ?: name }
                    val safe = name.substringAfterLast('/').substringAfterLast('\\').ifBlank { "planilla.xlsx" }
                    require(safe.matches(Regex(".*\\.(xlsx|xls|csv)$", RegexOption.IGNORE_CASE)))
                    val dest = File(notasBase(), safe)
                    if (dest.isFile) { // respaldar la anterior antes de reemplazar
                        val dir = File(notasBase(), "Copias").apply { mkdirs() }
                        val stamp = java.text.SimpleDateFormat("yyyyMMdd_HHmmss", java.util.Locale.US).format(java.util.Date())
                        dest.copyTo(File(dir, dest.nameWithoutExtension + "_" + stamp + "." + dest.extension), overwrite = true)
                    }
                    val bytes = contentResolver.openInputStream(u)!!.use { it.readBytes() }
                    require(bytes.size in 1..30_000_000)
                    dest.writeBytes(bytes); true
                }.getOrDefault(false)
                notasDone(if (ok) 1 else -1)
            }.start()
            return
        }
        if (requestCode == REQ_DOC) {
            val u = data?.data
            if (resultCode != RESULT_OK || u == null) { docsDone(-1); return }
            Thread {
                val ok = runCatching {
                    var name = "documento.pdf"
                    contentResolver.query(u, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) name = c.getString(0) ?: name }
                    val safe = name.substringAfterLast('/').substringAfterLast('\\').ifBlank { "documento.pdf" }
                    require(safe.matches(Regex(".*\\.(pdf|docx?|xlsx?|csv|txt|png|jpe?g)$", RegexOption.IGNORE_CASE)))
                    val bytes = contentResolver.openInputStream(u)!!.use { it.readBytes() }
                    require(bytes.size in 1..50_000_000)
                    File(docsBase(), safe).writeBytes(bytes); true
                }.getOrDefault(false)
                docsDone(if (ok) 1 else -1)
            }.start()
            return
        }
        if (requestCode != REQ_EXPORT && requestCode != REQ_IMPORT) return
        val kind = if (requestCode == REQ_EXPORT) "export" else "import"
        val uri = data?.data
        val password = pendingPassword
        if (resultCode != RESULT_OK || uri == null || password == null) { pendingPassword = null; return }
        val ok = runCatching {
            if (requestCode == REQ_EXPORT) {
                writeBackup(uri, password)
                runCatching { contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION) }
                getSharedPreferences("finance", MODE_PRIVATE).edit().putString("bkUri", uri.toString()).apply()
            } else {
                val bytes = contentResolver.openInputStream(uri)!!.use { it.readBytes() }
                require(bytes.size in 40..40_000_000 && bytes.copyOfRange(0, 8).contentEquals(MAGIC))
                val cipher = Cipher.getInstance("AES/GCM/NoPadding")
                cipher.init(Cipher.DECRYPT_MODE, backupKey(password, bytes.copyOfRange(8, 24)), GCMParameterSpec(128, bytes, 24, 12))
                val json = String(cipher.doFinal(bytes, 36, bytes.size - 36), Charsets.UTF_8)
                val o = org.json.JSONObject(json)
                val im = o.optJSONObject("_img"); o.remove("_img")
                if (im != null) for (k in Images.KINDS) {
                    val f = Images.file(this, k)
                    if (im.has(k)) f.writeBytes(android.util.Base64.decode(im.getString(k), android.util.Base64.NO_WRAP)) else f.delete()
                }
                Bridge().save(o.toString())
            }
        }.isSuccess
        backupDone(kind, ok)
    }

    private companion object {
        // Repositorio oficial del contenido de Égida (lo publica el Técnico). "Buscar actualizaciones" lee este archivo.
        const val CONTENIDO_URL = "https://raw.githubusercontent.com/dreamhell33/egida-contenido/main/version.json"
        const val CATALOGO_URL = "https://raw.githubusercontent.com/dreamhell33/egida-contenido/main/index.json"
        const val CONTENT_BASE = "https://raw.githubusercontent.com/dreamhell33/egida-contenido/main/"
        // Manifiesto de la APP (versionName + apk). Al abrir se revisa si hay versión nueva.
        const val APPVER_URL = "https://raw.githubusercontent.com/dreamhell33/egida/main/version.json"
        const val REQ_EXPORT = 41
        const val REQ_IMPORT = 42
        const val REQ_PHOTO = 43
        const val REQ_PICK = 44
        const val REQ_SHEET = 45
        const val REQ_IMG = 46
        const val REQ_EV = 47
        const val REQ_ZIP = 48
        const val REQ_NOTA = 49
        const val REQ_DOC = 50
        val MAGIC = "DHFINBK1".toByteArray()
        const val RECOVERY_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
        const val KEY_ALIAS = "finance_data"
        // Huella SHA-256 del certificado oficial de ÉGIDA (clave propia). Si el APK se repacka con otra clave, no abre.
        const val EXPECTED_SIG = "4AB5B5C938E92D720E676F9A114B72492246F6F998CA9C767D04842F75E952FF"
    }
}
