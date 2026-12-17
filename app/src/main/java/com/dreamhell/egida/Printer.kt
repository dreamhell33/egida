package com.dreamhell.egida

import android.annotation.SuppressLint
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import java.io.ByteArrayOutputStream
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject

/**
 * Impresora térmica de tirilla (58 u 80 mm) por Bluetooth, en el lenguaje ESC/POS que usan casi todas.
 * La impresora se empareja una vez en los ajustes de Bluetooth del teléfono; aquí solo se elige y se imprime.
 *
 * El texto llega línea por línea. Marcas al inicio de una línea:
 *   !B! título grande centrado · !C! centrado · !N! negrita · !L! línea de guiones
 */
internal object Printer {
    private val SPP: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")

    fun granted(context: Context) = Build.VERSION.SDK_INT < 31 ||
        context.checkSelfPermission(android.Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED

    private fun adapter(context: Context) = context.getSystemService(BluetoothManager::class.java)?.adapter

    /** {list:[{n,a}]} con los aparatos emparejados, o {error}. */
    @SuppressLint("MissingPermission")
    fun list(context: Context): String = runCatching {
        val ad = adapter(context) ?: return JSONObject().put("error", "Este teléfono no tiene Bluetooth.").toString()
        if (!ad.isEnabled) return JSONObject().put("error", "Enciende el Bluetooth del teléfono.").toString()
        val arr = JSONArray()
        ad.bondedDevices.forEach { arr.put(JSONObject().put("n", it.name ?: it.address).put("a", it.address)) }
        JSONObject().put("list", arr).toString()
    }.getOrElse { JSONObject().put("error", "No se pudo leer el Bluetooth.").toString() }

    private fun render(text: String, cols: Int): ByteArray {
        val out = ByteArrayOutputStream()
        fun w(vararg b: Int) = b.forEach { out.write(it) }
        fun txt(s: String) = out.write((s + "\n").toByteArray(charset("Cp850")))
        w(0x1B, 0x40)          // reiniciar
        w(0x1B, 0x74, 2)       // tabla de letras con tildes y ñ (CP850)
        text.split('\n').forEach { raw ->
            var line = raw
            when {
                line.startsWith("!B!") -> { w(0x1B, 0x61, 1); w(0x1B, 0x45, 1); w(0x1D, 0x21, 0x11); line = line.drop(3).take(cols / 2) }
                line.startsWith("!C!") -> { w(0x1B, 0x61, 1); line = line.drop(3) }
                line.startsWith("!N!") -> { w(0x1B, 0x45, 1); line = line.drop(3) }
                line.startsWith("!L!") -> line = "-".repeat(cols)
            }
            txt(line)
            w(0x1B, 0x61, 0); w(0x1B, 0x45, 0); w(0x1D, 0x21, 0)
        }
        w(0x1B, 0x64, 4)       // avanzar papel
        w(0x1D, 0x56, 66, 0)   // corte (las que no cortan lo ignoran)
        return out.toByteArray()
    }

    /** Imprime y devuelve null, o el mensaje de error para mostrar. */
    @SuppressLint("MissingPermission")
    fun print(context: Context, address: String, text: String, cols: Int): String? {
        val ad = adapter(context) ?: return "Este teléfono no tiene Bluetooth."
        if (!ad.isEnabled) return "Enciende el Bluetooth del teléfono."
        val dev = runCatching { ad.getRemoteDevice(address) }.getOrNull() ?: return "Elige de nuevo la impresora en Ajustes."
        return runCatching {
            runCatching { ad.cancelDiscovery() }
            val socket = dev.createRfcommSocketToServiceRecord(SPP)
            try {
                socket.connect()
                socket.outputStream.apply { write(render(text, cols.coerceIn(24, 64))); flush() }
                Thread.sleep(700)  // dar tiempo a que la impresora reciba todo antes de cerrar
            } finally { runCatching { socket.close() } }
            null
        }.getOrElse { "No se pudo conectar con la impresora. Revisa que esté encendida y cerca." }
    }
}
