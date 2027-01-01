package com.camdesk.camera.data

import android.content.Context
import com.camdesk.camera.protocol.PairingTarget

class PairingStore(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences("camdesk_prefs", Context.MODE_PRIVATE)

    fun loadLastTarget(): PairingTarget? {
        val host = prefs.getString(KEY_HOST, null)?.takeIf { it.isNotBlank() } ?: return null
        val port = prefs.getInt(KEY_PORT, 4747).takeIf { it in 1..65535 } ?: 4747
        val token = prefs.getString(KEY_TOKEN, null)?.takeIf { it.isNotBlank() } ?: return null
        val label = prefs.getString(KEY_LABEL, "").orEmpty()
        return PairingTarget(host = host, port = port, token = token, label = label)
    }

    fun saveLastTarget(target: PairingTarget) {
        prefs.edit()
            .putString(KEY_HOST, target.host)
            .putInt(KEY_PORT, target.port)
            .putString(KEY_TOKEN, target.token)
            .putString(KEY_LABEL, target.label)
            .apply()
    }

    fun clearLastTarget() {
        prefs.edit()
            .remove(KEY_HOST)
            .remove(KEY_PORT)
            .remove(KEY_TOKEN)
            .remove(KEY_LABEL)
            .apply()
    }

    var keepScreenOn: Boolean
        get() = prefs.getBoolean(KEY_KEEP_SCREEN_ON, true)
        set(value) = prefs.edit().putBoolean(KEY_KEEP_SCREEN_ON, value).apply()

    companion object {
        private const val KEY_HOST = "last_host"
        private const val KEY_PORT = "last_port"
        private const val KEY_TOKEN = "last_token"
        private const val KEY_LABEL = "last_label"
        private const val KEY_KEEP_SCREEN_ON = "keep_screen_on"
    }
}
