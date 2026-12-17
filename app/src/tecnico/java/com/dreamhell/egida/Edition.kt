package com.dreamhell.egida

import android.content.Context
import java.security.KeyFactory
import java.security.spec.PKCS8EncodedKeySpec
import java.util.Base64

/** Edición Técnico: lleva la clave privada del emisor. Este APK nunca se entrega a clientes. */
internal object Edition {
    private fun privateKey(context: Context) =
        context.assets.open("issuer_private.txt").bufferedReader().readText().trim().let {
            KeyFactory.getInstance("EC").generatePrivate(PKCS8EncodedKeySpec(Base64.getDecoder().decode(it)))
        }

    fun issue(context: Context, installationId: String, plan: String, grados: String, colegio: String): String = runCatching {
        License.issue(context, installationId, plan, grados, colegio, privateKey(context))
    }.getOrDefault("")

    /** Técnico: tabla completa pkg -> K_pkg (32B) desde package_keys.json. Le permite abrir cualquier paquete para demostrar. */
    fun allPackageKeys(context: Context): Map<String, ByteArray> = runCatching {
        val table = org.json.JSONObject(context.assets.open("package_keys.json").bufferedReader().readText())
        val out = HashMap<String, ByteArray>()
        table.keys().forEach { pkg ->
            runCatching { Base64.getDecoder().decode(table.getString(pkg)) }.getOrNull()?.takeIf { it.size == 32 }?.let { out[pkg] = it }
        }
        out
    }.getOrDefault(emptyMap())

    /** Emite el entitlement de paquetes: toma K_pkg de la tabla local package_keys.json (gitignored, solo Técnico). */
    fun issueEntitlement(context: Context, installationId: String, pkgs: List<String>): String = runCatching {
        val table = org.json.JSONObject(context.assets.open("package_keys.json").bufferedReader().readText())
        val keys = pkgs.associateWith { table.optString(it) }.filterValues { it.isNotBlank() }
        if (keys.isEmpty()) "" else License.issueEntitlement(context, installationId, keys, privateKey(context))
    }.getOrDefault("")
}
