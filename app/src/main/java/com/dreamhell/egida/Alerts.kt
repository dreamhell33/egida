package com.dreamhell.egida

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import java.time.LocalDate
import java.util.Calendar
import org.json.JSONArray

/**
 * Recordatorios del día (vencimientos, promociones, gastos fijos). La interfaz entrega la agenda de
 * los próximos días como [{d:"aaaa-mm-dd", t:"texto"}]; cada mañana se muestra lo que toca hoy.
 */
internal object Alerts {
    private const val PREFS = "finance_alerts"
    private const val CHANNEL = "avisos"

    fun store(context: Context, json: String) {
        if (json.length > 200_000) return
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("agenda", json).apply()
    }

    private fun items(context: Context): List<org.json.JSONObject> {
        val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("agenda", null) ?: return emptyList()
        return runCatching { val a = JSONArray(raw); (0 until a.length()).map { a.getJSONObject(it) } }.getOrDefault(emptyList())
    }

    /** Hora del aviso ("HH:mm") que eligió la persona para ese grupo; 08:00 si no viene. */
    private fun hora(o: org.json.JSONObject): String = o.optString("h").takeIf { Regex("\\d\\d:\\d\\d").matches(it) } ?: "08:00"

    /** Programa la próxima alarma: la hora más cercana, de cualquier grupo, que tenga algo que avisar. */
    fun schedule(context: Context) {
        val now = System.currentTimeMillis()
        val next = items(context).mapNotNull { o ->
            runCatching {
                java.time.LocalDateTime.parse(o.optString("d") + "T" + hora(o)).atZone(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli()
            }.getOrNull()
        }.filter { it > now }.minOrNull() ?: return
        val pi = PendingIntent.getBroadcast(context, 1, Intent(context, AlertReceiver::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val exact = android.os.Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()
        runCatching { if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pi) else am.setWindow(AlarmManager.RTC_WAKEUP, next, 10 * 60_000L, pi) }
            .onFailure { am.setWindow(AlarmManager.RTC_WAKEUP, next, 10 * 60_000L, pi) }
    }

    /** Muestra lo de hoy cuya hora ya llegó y aún no se ha mostrado: una notificación por grupo, sin mezclarlos. */
    fun show(context: Context) {
        val today = LocalDate.now().toString()
        val nowH = java.time.LocalTime.now().toString().take(5)
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val seenRaw = prefs.getString("shown", "") ?: ""
        val seen = if (seenRaw.startsWith(today)) seenRaw.split(";").drop(1).toMutableSet() else mutableSetOf()
        val due = items(context).filter { it.optString("d") == today && hora(it) <= nowH && (it.optString("g", "negocio") + "|" + hora(it)) !in seen }
        if (due.isEmpty()) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.createNotificationChannel(NotificationChannel(CHANNEL, "Avisos del negocio", NotificationManager.IMPORTANCE_DEFAULT))
        val open = PendingIntent.getActivity(context, 0, Intent(context, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        due.groupBy { it.optString("g", "negocio") }.forEach { (g, list) ->
            val lines = list.map { it.optString("t") }
            val name = list.first().optString("n").ifEmpty { "Avisos" }
            val n = android.app.Notification.Builder(context, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle(if (lines.size == 1) name else name + " · " + lines.size + " avisos")
                .setContentText(lines.first())
                .setStyle(android.app.Notification.BigTextStyle().bigText(lines.joinToString("\n")))
                .setContentIntent(open).setAutoCancel(true).build()
            runCatching { nm.notify(when (g) { "prest" -> 2; "pagos" -> 3; else -> 1 }, n) }
            list.forEach { seen.add(g + "|" + hora(it)) }
        }
        prefs.edit().putString("shown", today + ";" + seen.joinToString(";")).apply()
    }
}

class AlertReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        // Tras reiniciar el teléfono solo se reprograma; a las 8:00 se muestra y se programa el día siguiente.
        if (intent.action != Intent.ACTION_BOOT_COMPLETED) Alerts.show(context)
        Alerts.schedule(context)
    }
}
