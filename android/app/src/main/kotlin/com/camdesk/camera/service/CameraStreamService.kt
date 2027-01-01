package com.camdesk.camera.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.LifecycleRegistry
import com.camdesk.camera.CamDeskApp
import com.camdesk.camera.MainActivity
import com.camdesk.camera.R
import com.camdesk.camera.protocol.ConnectionPhase
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch

/**
 * Foreground camera service keeping the low-latency Wi-Fi radio lock, CPU wake lock,
 * and CameraX lifecycle alive while streaming to CamDesk PC (even in dimmed/pocket mode).
 */
class CameraStreamService : Service(), LifecycleOwner {

    private val lifecycleRegistry = LifecycleRegistry(this)
    override val lifecycle: Lifecycle get() = lifecycleRegistry

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var statusJob: Job? = null
    private var wifiLock: WifiManager.WifiLock? = null
    private var wakeLock: PowerManager.WakeLock? = null

    private val streamController by lazy { (application as CamDeskApp).streamController }

    override fun onCreate() {
        super.onCreate()
        lifecycleRegistry.handleLifecycleEvent(Lifecycle.Event.ON_CREATE)
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            streamController.stopSession()
            stopSelf()
            return START_NOT_STICKY
        }

        val initialNotification = buildNotification("Connecting to CamDesk PC…")
        try {
            val fgsType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA
            } else {
                0
            }
            ServiceCompat.startForeground(this, NOTIFICATION_ID, initialNotification, fgsType)
        } catch (_: Throwable) {
            // If Android blocks foreground camera start (e.g. missing permission), clean up safely.
            streamController.stopSession("Camera permission is required to start streaming.")
            stopSelf()
            return START_NOT_STICKY
        }

        acquireLocks()
        lifecycleRegistry.handleLifecycleEvent(Lifecycle.Event.ON_START)
        lifecycleRegistry.handleLifecycleEvent(Lifecycle.Event.ON_RESUME)

        streamController.attachServiceLifecycle(this)
        observeNotificationUpdates()

        return START_NOT_STICKY
    }

    private fun observeNotificationUpdates() {
        statusJob?.cancel()
        statusJob = scope.launch {
            streamController.uiState.collectLatest { state ->
                val text = when (state.phase) {
                    ConnectionPhase.CONNECTING -> "Pairing with ${state.target?.displayAddress() ?: "PC"}…"
                    ConnectionPhase.RECONNECTING -> "Reconnecting to ${state.target?.displayAddress() ?: "PC"}…"
                    ConnectionPhase.CONNECTED -> {
                        val fps = state.telemetry.fps.toInt()
                        val rtt = state.telemetry.latencyMs
                        val transport = state.target?.transportLabel ?: "Wi-Fi"
                        val pause = if (state.settings.paused) " · Paused" else ""
                        "$transport · ${fps} fps · ${rtt} ms$pause"
                    }
                    ConnectionPhase.DISCONNECTED -> "CamDesk Camera stopped"
                }
                val manager = getSystemService(NotificationManager::class.java)
                manager?.notify(NOTIFICATION_ID, buildNotification(text))
            }
        }
    }

    private fun acquireLocks() {
        if (wifiLock == null) {
            val wifiManager = applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
            val lockMode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                WifiManager.WIFI_MODE_FULL_LOW_LATENCY
            } else {
                @Suppress("DEPRECATION")
                WifiManager.WIFI_MODE_FULL_HIGH_PERF
            }
            wifiLock = wifiManager?.createWifiLock(lockMode, "CamDesk:LowLatencyWifi")?.apply {
                setReferenceCounted(false)
                try {
                    acquire()
                } catch (_: Throwable) {
                }
            }
        }

        if (wakeLock == null) {
            val powerManager = applicationContext.getSystemService(Context.POWER_SERVICE) as? PowerManager
            wakeLock = powerManager?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "CamDesk:StreamCpu")?.apply {
                setReferenceCounted(false)
                try {
                    acquire(6 * 60 * 60 * 1000L) // Safety cap: 6 hours
                } catch (_: Throwable) {
                }
            }
        }
    }

    private fun releaseLocks() {
        try {
            if (wifiLock?.isHeld == true) wifiLock?.release()
        } catch (_: Throwable) {
        }
        wifiLock = null

        try {
            if (wakeLock?.isHeld == true) wakeLock?.release()
        } catch (_: Throwable) {
        }
        wakeLock = null
    }

    private fun createNotificationChannel() {
        val manager = getSystemService(NotificationManager::class.java) ?: return
        val existing = manager.getNotificationChannel(CHANNEL_ID)
        if (existing != null) return
        val channel = NotificationChannel(
            CHANNEL_ID,
            "Live Camera Stream",
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = "Keeps your phone streaming smoothly to CamDesk on your PC."
            setShowBadge(false)
        }
        manager.createNotificationChannel(channel)
    }

    private fun buildNotification(subtitle: String): Notification {
        val openIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val openPending = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val stopIntent = Intent(this, CameraStreamService::class.java).apply {
            action = ACTION_STOP
        }
        val stopPending = PendingIntent.getService(
            this,
            1,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("CamDesk Camera")
            .setContentText(subtitle)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentIntent(openPending)
            .setOngoing(true)
            .setSilent(true)
            .setColor(0xFF6EF28A.toInt())
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .addAction(0, "Stop", stopPending)
            .build()
    }

    override fun onDestroy() {
        statusJob?.cancel()
        scope.cancel()
        streamController.detachServiceLifecycle(this)
        lifecycleRegistry.handleLifecycleEvent(Lifecycle.Event.ON_PAUSE)
        lifecycleRegistry.handleLifecycleEvent(Lifecycle.Event.ON_STOP)
        lifecycleRegistry.handleLifecycleEvent(Lifecycle.Event.ON_DESTROY)
        releaseLocks()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        private const val CHANNEL_ID = "camdesk_stream"
        private const val NOTIFICATION_ID = 4747
        const val ACTION_START = "com.camdesk.camera.START"
        const val ACTION_STOP = "com.camdesk.camera.STOP"

        fun start(context: Context) {
            val intent = Intent(context, CameraStreamService::class.java).apply {
                action = ACTION_START
            }
            ContextCompat.startForegroundService(context, intent)
        }

        fun stop(context: Context) {
            val intent = Intent(context, CameraStreamService::class.java).apply {
                action = ACTION_STOP
            }
            try {
                context.stopService(intent)
            } catch (_: Throwable) {
            }
        }
    }
}

