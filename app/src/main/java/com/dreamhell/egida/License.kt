package com.dreamhell.egida

import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import java.security.KeyFactory
import java.security.MessageDigest
import java.security.PrivateKey
import java.security.PublicKey
import java.security.SecureRandom
import java.security.Signature
import java.security.spec.X509EncodedKeySpec
import java.time.LocalDate
import java.time.ZoneOffset
import java.util.Base64
import org.json.JSONArray
import org.json.JSONObject

/**
 * Licencias de ÉGIDA sin conexión: un código firmado (ECDSA P-256) atado a este teléfono.
 * La licencia es POR GRADOS: un solo código puede abrir uno o varios grados, o ser institucional
 * (todos los grados). La base de la app y el Asistente PIAR siempre están incluidos; los grados
 * se venden aparte. El APK Cliente solo trae la clave pública; la privada vive en la edición Técnico.
 */
internal object License {
    private const val HEADER = "EGI1"
    private const val PRODUCT = "egida"
    private const val PREFS = "egida_license"
    /** SHA-256 del certificado de firma oficial de DREAMHELL (CN=DREAMHELL EGIDA). Anti-recompilado. */
    private const val OFFICIAL_CERT = "4ab5b5c938e92d720e676f9a114b72492246f6f998ca9c767d04842f75e952ff"
    private val hex32 = Regex("[0-9a-f]{32}")
    private val tokenRx = Regex("""EGI1\.[A-Za-z0-9_\-]{20,1200}\.[A-Za-z0-9_\-]{20,200}""")
    private val requestRx = Regex("""\b([0-9a-f]{32})\b""")
    private val enc = Base64.getUrlEncoder().withoutPadding()
    private val dec = Base64.getUrlDecoder()
    /** Entitlement de paquetes cifrados: token aparte (tamaño libre) que lleva las llaves K_pkg pagadas. */
    private const val ENT_HEADER = "EGIENT1"
    private val entRx = Regex("""EGIENT1\.[A-Za-z0-9_\-]{20,40000}\.[A-Za-z0-9_\-]{20,200}""")

    /** Grados licenciables (orden de presentación). "INST" = institucional (todos). */
    val GRADOS = linkedMapOf(
        "T" to "Transición", "1" to "1°", "2" to "2°", "3" to "3°", "4" to "4°", "5" to "5°",
        "6" to "6°", "7" to "7°", "8" to "8°", "9" to "9°", "10" to "10°", "11" to "11°", "INST" to "Institucional (todos)"
    )
    private val GRADE_KEYS = GRADOS.keys
    val PLANS = linkedMapOf("TRIAL_7D" to "Prueba 7 días", "MONTH_1" to "1 mes", "MONTH_6" to "6 meses", "YEAR_1" to "1 año", "PERPETUA" to "Permanente")
    private val PERPETUA_UNTIL = LocalDate.of(9999, 12, 31)

    private fun expires(plan: String, start: LocalDate): LocalDate? = when (plan) {
        "TRIAL_7D" -> start.plusDays(7)
        "MONTH_1" -> start.plusMonths(1)
        "MONTH_6" -> start.plusMonths(6)
        "YEAR_1" -> start.plusYears(1)
        "PERPETUA" -> PERPETUA_UNTIL
        else -> null
    }

    /** Valida y normaliza una lista de grados separada por comas, p. ej. "1,2,3" o "INST". */
    private fun normGrades(raw: String): String {
        val parts = raw.split(',', ' ', ';').map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        if (parts.isEmpty() || parts.any { it !in GRADE_KEYS }) return ""
        if ("INST" in parts) return "INST"
        return parts.sortedBy { GRADE_KEYS.indexOf(it) }.joinToString(",")
    }
    /** Grados concretos que abre una licencia (INST se expande a todos los grados reales). */
    private fun expand(grades: String): List<String> =
        if (grades == "INST") GRADE_KEYS.filter { it != "INST" } else grades.split(',').filter { it.isNotEmpty() }

    private fun hex(bytes: ByteArray) = bytes.joinToString("") { "%02x".format(it.toInt() and 255) }
    private fun sha256(value: String) = hex(MessageDigest.getInstance("SHA-256").digest(value.toByteArray()))
    private fun issuerId(key: PublicKey) = hex(MessageDigest.getInstance("SHA-256").digest(key.encoded)).take(16)

    @Volatile private var trustedCache: Boolean? = null
    /** SHA-256 de los certificados con que está firmado el APK que se está ejecutando. */
    private fun appCertDigest(context: Context): List<String> = runCatching {
        val pm = context.packageManager
        val md = MessageDigest.getInstance("SHA-256")
        val sigs: Array<android.content.pm.Signature>? =
            if (Build.VERSION.SDK_INT >= 28) {
                val info = pm.getPackageInfo(context.packageName, PackageManager.GET_SIGNING_CERTIFICATES)
                val si = info.signingInfo
                when {
                    si == null -> null
                    si.hasMultipleSigners() -> si.apkContentsSigners
                    else -> si.signingCertificateHistory
                }
            } else {
                @Suppress("DEPRECATION")
                pm.getPackageInfo(context.packageName, PackageManager.GET_SIGNATURES).signatures
            }
        (sigs ?: emptyArray()).map { hex(md.digest(it.toByteArray())) }
    }.getOrNull() ?: emptyList()

    /** true solo si esta copia está firmada por DREAMHELL (no recompilada ni re-firmada). */
    private fun trusted(context: Context): Boolean {
        trustedCache?.let { return it }
        val ok = appCertDigest(context).any { it.equals(OFFICIAL_CERT, ignoreCase = true) }
        trustedCache = ok
        return ok
    }

    /** Expuesta por si la interfaz quiere avisar que la copia no es oficial. */
    fun isTrusted(context: Context): Boolean = trusted(context)

    private fun issuers(context: Context): List<PublicKey> = runCatching {
        context.assets.open("license_issuers.txt").bufferedReader().readLines().map(String::trim)
            .filter { it.isNotEmpty() && !it.startsWith("#") }.take(4).mapNotNull {
                runCatching { KeyFactory.getInstance("EC").generatePublic(X509EncodedKeySpec(Base64.getDecoder().decode(it))) }.getOrNull()
            }
    }.getOrDefault(emptyList())

    @SuppressLint("HardwareIds")
    private fun softId(context: Context): String {
        val aid = runCatching { Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID) }.getOrNull()
        if (!aid.isNullOrBlank()) return sha256("egida-install|com.dreamhell.egida|$aid").take(32)
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        prefs.getString("id", null)?.takeIf { hex32.matches(it) }?.let { return it }
        return hex(ByteArray(16).also { SecureRandom().nextBytes(it) }).also { prefs.edit().putString("id", it).commit() }
    }

    @Volatile private var hard: String? = null

    /** Identificador de fábrica (Widevine): no cambia al borrar datos, reinstalar ni formatear. */
    private fun hardId(): String? {
        hard?.let { return it.ifEmpty { null } }
        val v = runCatching {
            val drm = android.media.MediaDrm(java.util.UUID.fromString("edef8ba9-79d6-4ace-a3c8-27dcd51d21ed"))
            try { drm.getPropertyByteArray(android.media.MediaDrm.PROPERTY_DEVICE_UNIQUE_ID) }
            finally { if (android.os.Build.VERSION.SDK_INT >= 28) drm.close() else @Suppress("DEPRECATION") drm.release() }
        }.getOrNull()?.takeIf { it.size >= 8 }?.let { sha256("egida-hw|" + hex(it)).take(32) } ?: ""
        hard = v
        return v.ifEmpty { null }
    }

    fun installationId(context: Context): String = hardId() ?: softId(context)
    private fun ids(context: Context) = listOfNotNull(hardId(), softId(context))

    /** Solo Técnico la usa (con la clave privada). colegio es opcional (para licencias institucionales). */
    fun issue(context: Context, installationId: String, plan: String, gradesRaw: String, colegio: String, key: PrivateKey): String {
        val grades = normGrades(gradesRaw); if (grades.isEmpty() || plan !in PLANS) return ""
        val today = LocalDate.now(ZoneOffset.UTC)
        val until = expires(plan, today) ?: return ""
        val issuer = issuers(context).firstOrNull() ?: return ""
        if (!hex32.matches(installationId)) return ""
        val col = colegio.replace('|', ' ').trim().take(40)
        val licId = hex(ByteArray(8).also { SecureRandom().nextBytes(it) })
        val payload = listOf(HEADER, PRODUCT, licId, installationId, plan, today.toString(), until.toString(), issuerId(issuer), grades)
            .let { if (col.isEmpty()) it else it + col }.joinToString("|").toByteArray()
        val signature = Signature.getInstance("SHA256withECDSA").apply { initSign(key); update(payload) }.sign()
        return "$HEADER.${enc.encodeToString(payload)}.${enc.encodeToString(signature)}"
    }

    private class Check(val kind: String, val detail: String, val plan: String = "", val until: LocalDate? = null, val grades: String = "", val colegio: String = "")

    private fun verify(context: Context, token: String, today: LocalDate): Check {
        val bad = Check("invalid", "El código de licencia no es válido.")
        val parts = token.trim().split('.')
        if (token.length > 1600 || parts.size != 3 || parts[0] != HEADER) return bad
        val payload = runCatching { dec.decode(parts[1]) }.getOrNull() ?: return bad
        val signature = runCatching { dec.decode(parts[2]) }.getOrNull() ?: return bad
        val f = String(payload).split('|')
        if (f.size !in 9..10 || f[0] != HEADER || f[1] != PRODUCT) return bad
        if (normGrades(f[8]) != f[8]) return bad
        val issued = runCatching { LocalDate.parse(f[5]) }.getOrNull() ?: return bad
        val until = runCatching { LocalDate.parse(f[6]) }.getOrNull() ?: return bad
        if (expires(f[4], issued) != until) return bad
        val issuer = issuers(context).firstOrNull { issuerId(it) == f[7] }
            ?: return Check("invalid", "Esta licencia no fue emitida por DREAMHELL.")
        val ok = runCatching {
            Signature.getInstance("SHA256withECDSA").apply { initVerify(issuer); update(payload) }.verify(signature)
        }.getOrDefault(false)
        if (!ok) return Check("invalid", "La firma de la licencia no es válida.")
        if (f[3] !in ids(context)) return Check("wrong", "Esta licencia es de otro teléfono. Pide una para este equipo.")
        val colegio = f.getOrElse(9) { "" }
        return when {
            today.isBefore(issued.minusDays(1)) -> Check("clock", "Revisa la fecha y la hora del teléfono.")
            !today.isBefore(until) -> Check("expired", "Tu licencia venció.", f[4], until, f[8], colegio)
            else -> Check("active", "Licencia vigente.", f[4], until, f[8], colegio)
        }
    }

    private fun tokens(context: Context) =
        (context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("tokens", "") ?: "").split('\n').filter { it.isNotBlank() }

    private fun best(context: Context): Pair<Check, Set<String>> {
        if (!trusted(context))
            return Check("tampered", "Esta copia de Égida no es la versión oficial de DREAMHELL. Descárgala del canal oficial para activar tus grados.") to emptySet()
        if (BuildConfig.IS_TECHNICIAN)
            return Check("active", "Edición Técnico: todos los grados.", "PERPETUA", PERPETUA_UNTIL, "INST") to GRADE_KEYS.filter { it != "INST" }.toSet()
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val today = LocalDate.now(ZoneOffset.UTC)
        val maxDay = prefs.getLong("max_day", Long.MIN_VALUE)
        if (maxDay != Long.MIN_VALUE && today.toEpochDay() < maxDay - 1)
            return Check("clock", "La fecha del teléfono retrocedió. Corrige la fecha y la hora.") to emptySet()
        if (today.toEpochDay() > maxDay) prefs.edit().putLong("max_day", today.toEpochDay()).apply()
        val checks = tokens(context).map { verify(context, it, today) }
        val active = checks.filter { it.kind == "active" }
        val grados = active.flatMap { expand(it.grades) }.toSortedSet(compareBy { GRADE_KEYS.indexOf(it) })
        val head = active.maxByOrNull { it.until!! }
            ?: checks.firstOrNull { it.kind == "expired" }
            ?: Check("none", "Aún no has activado ninguna licencia. La base y el Asistente PIAR ya están incluidos.")
        return head to grados
    }

    fun statusJson(context: Context): String {
        val (s, grados) = best(context)
        val today = LocalDate.now(ZoneOffset.UTC).toEpochDay()
        val arr = JSONArray(); grados.forEach { arr.put(it) }
        val labels = JSONArray(); grados.forEach { labels.put(GRADOS[it]) }
        return JSONObject()
            .put("active", s.kind == "active").put("kind", s.kind).put("detail", s.detail)
            .put("trial", s.plan == "TRIAL_7D")
            .put("days", if (s.until != null && s.until != PERPETUA_UNTIL) s.until.toEpochDay() - today else JSONObject.NULL)
            .put("plan", PLANS[s.plan] ?: "").put("perpetua", s.until == PERPETUA_UNTIL)
            .put("until", if (s.until != null && s.until != PERPETUA_UNTIL) s.until.minusDays(1).toString() else "")
            .put("colegio", s.colegio).put("tech", BuildConfig.IS_TECHNICIAN && trusted(context)).put("id", installationId(context))
            .put("grados", arr).put("gradosTxt", labels).toString()
    }

    fun activate(context: Context, text: String): String {
        val clean = text.replace(Regex("\\s+"), "")
        val token = tokenRx.find(clean)?.value
        val entToken = entRx.find(clean)?.value
        // Entitlement de paquetes (puede venir solo o junto con la licencia).
        var entMsg = ""
        if (trusted(context) && !BuildConfig.IS_TECHNICIAN && entToken != null) {
            val keys = verifyEntitlement(context, entToken)
            if (keys != null) {
                context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                    .putString(ENT_PREFS_KEY, (listOf(entToken) + savedEntitlements(context).filter { it != entToken }).take(8).joinToString("\n")).commit()
                entMsg = " Paquetes activados: ${keys.size}."
            } else entMsg = " (El entitlement de paquetes no es válido para este equipo.)"
        }
        val result = when {
            !trusted(context) -> Check("invalid", "Esta copia de Égida no es la versión oficial de DREAMHELL. Descárgala del canal oficial.")
            BuildConfig.IS_TECHNICIAN -> Check("invalid", "La edición Técnico no necesita licencia.")
            token == null -> if (entMsg.isNotEmpty())
                    Check("active", "Paquetes activados.")  // solo entitlement, sin licencia nueva
                else Check("invalid", "No encontré una licencia de ÉGIDA en ese texto.")
            else -> verify(context, token, LocalDate.now(ZoneOffset.UTC))
        }
        val savedLic = token != null && result.kind == "active"
        if (savedLic) context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString("tokens", (listOf(token!!) + tokens(context).filter { it != token }).take(8).joinToString("\n")).commit()
        val ok = result.kind == "active" || (token == null && entMsg.startsWith(" Paquetes activados"))
        val gr = expand(result.grades).mapNotNull { GRADOS[it] }.joinToString(", ")
        val base = if (savedLic) "Licencia activada." + (if (gr.isNotEmpty()) " Grados: $gr." else "")
                   else if (ok) "Listo." else result.detail
        return JSONObject().put("ok", ok).put("msg", base + entMsg).toString()
    }

    /** Solo Técnico: devuelve {token, plan, grados, until} o {error}. */
    fun issueJson(context: Context, requestText: String, plan: String, gradesRaw: String, colegio: String): String {
        if (!trusted(context)) return JSONObject().put("error", "Copia no oficial de Égida: no se pueden generar licencias.").toString()
        val id = requestRx.find(requestText.lowercase())?.groupValues?.get(1)
            ?: return JSONObject().put("error", "No encontré el código del teléfono (32 letras y números).").toString()
        val grades = normGrades(gradesRaw)
        if (grades.isEmpty()) return JSONObject().put("error", "Elige al menos un grado válido.").toString()
        val token = Edition.issue(context, id, plan, grades, colegio)
        if (token.isEmpty()) return JSONObject().put("error", "No se pudo generar la licencia.").toString()
        val until = expires(plan, LocalDate.now(ZoneOffset.UTC))!!
        val gr = expand(grades).mapNotNull { GRADOS[it] }.joinToString(", ")
        return JSONObject().put("token", token).put("plan", PLANS[plan]).put("grados", gr)
            .put("until", if (until == PERPETUA_UNTIL) "Permanente" else until.minusDays(1).toString()).toString()
    }

    // ===== Paquetes cifrados (EGIENT1 + .egz) =====
    private const val ENT_PREFS_KEY = "entitlements"

    /** Solo Técnico: emite el entitlement EGIENT1 para los paquetes elegidos. Devuelve {token} o {error}. */
    fun issueEntJson(context: Context, requestText: String, pkgsJson: String): String {
        if (!trusted(context)) return JSONObject().put("error", "Copia no oficial de Égida.").toString()
        val id = requestRx.find(requestText.lowercase())?.groupValues?.get(1)
            ?: return JSONObject().put("error", "No encontré el código del teléfono (32 letras y números).").toString()
        val pkgs = runCatching {
            val a = JSONArray(pkgsJson); (0 until a.length()).map { a.getString(it) }.filter { it.isNotBlank() }
        }.getOrDefault(emptyList())
        if (pkgs.isEmpty()) return JSONObject().put("error", "Elige al menos un paquete.").toString()
        val token = Edition.issueEntitlement(context, id, pkgs)
        if (token.isEmpty()) return JSONObject().put("error", "No se pudo generar el entitlement (¿falta la tabla de llaves package_keys.json?).").toString()
        return JSONObject().put("token", token).put("paquetes", pkgs.size).toString()
    }

    /** Solo Técnico (con la privada): firma un EGIENT1 con las llaves de los paquetes pagados. keys: pkg -> K_pkg (Base64 estándar). */
    fun issueEntitlement(context: Context, installationId: String, keys: Map<String, String>, key: PrivateKey): String {
        if (!hex32.matches(installationId)) return ""
        val valid = keys.filterKeys { it.isNotBlank() }.filterValues { it.isNotBlank() }
        if (valid.isEmpty()) return ""
        val issuer = issuers(context).firstOrNull() ?: return ""
        val keysJson = JSONObject(); valid.forEach { (pkg, k) -> keysJson.put(pkg, k) }
        val licId = hex(ByteArray(8).also { SecureRandom().nextBytes(it) })
        val json = JSONObject().put("v", 1).put("iid", installationId).put("iss", issuerId(issuer))
            .put("lic", licId).put("keys", keysJson).toString()
        val bytes = json.toByteArray(Charsets.UTF_8)
        val signature = Signature.getInstance("SHA256withECDSA").apply { initSign(key); update(bytes) }.sign()
        return "$ENT_HEADER.${enc.encodeToString(bytes)}.${enc.encodeToString(signature)}"
    }

    /** Verifica un EGIENT1 (firma + emisor conocido + atado a este equipo) y devuelve pkg -> K_pkg(32B), o null. */
    private fun verifyEntitlement(context: Context, token: String): Map<String, ByteArray>? {
        val parts = token.trim().split('.')
        if (parts.size != 3 || parts[0] != ENT_HEADER) return null
        val b = runCatching { dec.decode(parts[1]) }.getOrNull() ?: return null
        val sig = runCatching { dec.decode(parts[2]) }.getOrNull() ?: return null
        val obj = runCatching { JSONObject(String(b, Charsets.UTF_8)) }.getOrNull() ?: return null
        val issuer = issuers(context).firstOrNull { issuerId(it) == obj.optString("iss") } ?: return null
        val ok = runCatching { Signature.getInstance("SHA256withECDSA").apply { initVerify(issuer); update(b) }.verify(sig) }.getOrDefault(false)
        if (!ok || obj.optString("iid") !in ids(context)) return null
        val keysObj = obj.optJSONObject("keys") ?: return null
        val out = HashMap<String, ByteArray>()
        keysObj.keys().forEach { pkg ->
            runCatching { Base64.getDecoder().decode(keysObj.getString(pkg)) }.getOrNull()?.takeIf { it.size == 32 }?.let { out[pkg] = it }
        }
        return out.ifEmpty { null }
    }

    private fun savedEntitlements(context: Context): List<String> =
        (context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(ENT_PREFS_KEY, "") ?: "").split('\n').filter { it.isNotBlank() }

    /** Todas las llaves pkg -> K_pkg que este equipo tiene autorizadas. El Técnico tiene la tabla completa (abre todo para demostrar). */
    fun packageKeys(context: Context): Map<String, ByteArray> {
        if (!trusted(context)) return emptyMap()
        if (BuildConfig.IS_TECHNICIAN) return Edition.allPackageKeys(context)
        val all = HashMap<String, ByteArray>()
        savedEntitlements(context).forEach { tok -> verifyEntitlement(context, tok)?.let { all.putAll(it) } }
        return all
    }

    /** ¿Este equipo puede abrir el paquete pkg? (Técnico abre cualquiera para demostrar.) */
    fun canOpen(context: Context, pkg: String): Boolean =
        trusted(context) && (BuildConfig.IS_TECHNICIAN || packageKeys(context).containsKey(pkg))

    /**
     * Descifra el claro de un .egz { v, typ:"EGZ", pkg, iv(b64 12B), ct(b64 ct+tag16) } con la llave autorizada.
     * Devuelve el JSON claro { pkg, modulos:[...] } o null si no está autorizado o falla.
     */
    fun decryptEgz(context: Context, egzText: String): String? {
        val o = runCatching { JSONObject(egzText) }.getOrNull() ?: return null
        if (o.optString("typ") != "EGZ") return null
        val pkg = o.optString("pkg"); if (pkg.isBlank()) return null
        val k = packageKeys(context)[pkg] ?: return null
        val iv = runCatching { Base64.getDecoder().decode(o.optString("iv")) }.getOrNull()?.takeIf { it.size == 12 } ?: return null
        val ct = runCatching { Base64.getDecoder().decode(o.optString("ct")) }.getOrNull()?.takeIf { it.size > 16 } ?: return null
        return runCatching {
            val cipher = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(javax.crypto.Cipher.DECRYPT_MODE, javax.crypto.spec.SecretKeySpec(k, "AES"), javax.crypto.spec.GCMParameterSpec(128, iv))
            String(cipher.doFinal(ct), Charsets.UTF_8)
        }.getOrNull()
    }
}
