package com.bugpassport.service

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import com.bugpassport.MainActivity
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/**
 * Foreground service keeping user-initiated diagnostic investigations resilient
 * across screen rotation, navigation changes, and background switching.
 */
class InvestigationForegroundService : Service() {

    companion object {
        const val CHANNEL_ID = "bug_passport_investigation"
        const val NOTIFICATION_ID = 7001
        const val ACTION_START = "com.bugpassport.action.START_INVESTIGATION"
        const val ACTION_STOP = "com.bugpassport.action.STOP_INVESTIGATION"
        const val EXTRA_SESSION_ID = "extra_session_id"
        const val EXTRA_TITLE = "extra_title"

        @Volatile
        var onStopRequestedFromNotification: (suspend (String) -> Unit)? = null

        fun start(context: Context, sessionId: String, title: String) {
            val intent = Intent(context, InvestigationForegroundService::class.java).apply {
                action = ACTION_START
                putExtra(EXTRA_SESSION_ID, sessionId)
                putExtra(EXTRA_TITLE, title)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun stop(context: Context) {
            // Use stopService directly rather than startService(ACTION_STOP) so backgrounded apps
            // never throw BackgroundServiceStartNotAllowedException on Android 12+.
            try {
                context.stopService(Intent(context, InvestigationForegroundService::class.java))
            } catch (_: Exception) {
                // Safe no-op if already stopped
            }
        }
    }

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var currentSessionId: String? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        ensureChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                val sid = intent.getStringExtra(EXTRA_SESSION_ID) ?: currentSessionId
                if (sid != null) {
                    val callback = onStopRequestedFromNotification
                    serviceScope.launch {
                        try {
                            callback?.invoke(sid)
                        } catch (_: Exception) {
                            // Session stop failures must not crash the notification action handler
                        }
                    }
                }
                ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }

            ACTION_START -> {
                val sessionId = intent.getStringExtra(EXTRA_SESSION_ID) ?: return START_NOT_STICKY
                val title = intent.getStringExtra(EXTRA_TITLE) ?: "Diagnostic Investigation"
                currentSessionId = sessionId

                val openIntent = Intent(this, MainActivity::class.java).apply {
                    this.flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
                }
                val openPending = PendingIntent.getActivity(
                    this,
                    0,
                    openIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )

                val stopIntent = Intent(this, InvestigationForegroundService::class.java).apply {
                    action = ACTION_STOP
                    putExtra(EXTRA_SESSION_ID, sessionId)
                }
                val stopPending = PendingIntent.getService(
                    this,
                    1,
                    stopIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )

                val notification = NotificationCompat.Builder(this, CHANNEL_ID)
                    .setContentTitle("Bug Passport Investigation Active")
                    .setContentText("Collecting bounded logs: $title")
                    .setSmallIcon(android.R.drawable.ic_menu_info_details)
                    .setOngoing(true)
                    .setOnlyAlertOnce(true)
                    .setContentIntent(openPending)
                    .addAction(
                        android.R.drawable.ic_media_pause,
                        "Stop Investigation",
                        stopPending
                    )
                    .build()

                val fgsType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
                } else {
                    0
                }
                ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, fgsType)
                return START_STICKY
            }
        }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        serviceScope.cancel()
        super.onDestroy()
    }

    private fun ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Active Diagnostic Investigations",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Displays persistent status while a user-initiated Bug Passport investigation is active."
            }
            nm.createNotificationChannel(channel)
        }
    }
}
