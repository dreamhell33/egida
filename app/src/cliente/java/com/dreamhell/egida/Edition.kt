package com.dreamhell.egida

import android.content.Context

/** Edición Cliente: no contiene la clave del emisor y no puede generar licencias. */
internal object Edition {
    @Suppress("UNUSED_PARAMETER")
    fun issue(context: Context, installationId: String, plan: String, grados: String, colegio: String): String = ""

    @Suppress("UNUSED_PARAMETER")
    fun issueEntitlement(context: Context, installationId: String, pkgs: List<String>): String = ""

    @Suppress("UNUSED_PARAMETER")
    fun allPackageKeys(context: Context): Map<String, ByteArray> = emptyMap()
}
