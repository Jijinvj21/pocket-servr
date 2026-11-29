package expo.modules.hostshare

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
import android.os.Environment
import android.os.IBinder
import android.os.PowerManager
import android.os.StatFs
import androidx.core.app.NotificationCompat
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Foreground service that keeps the phone's file server running while the host shares,
 * with a persistent notification and a Stop action. It reports its address and storage to
 * the Pocket Media server every 20 s (the server marks it offline after 60 s of silence).
 */
class HostShareService : Service() {
  companion object {
    const val EXTRA_TOKEN = "token"
    const val EXTRA_SERVER = "server"
    const val EXTRA_SERVER_PORT = "serverPort"
    const val EXTRA_PORT = "port"
    const val EXTRA_NAME = "name"
    private const val ACTION_STOP = "expo.modules.hostshare.STOP"
    private const val CHANNEL = "pocket_media_sharing"
    private const val NOTIFICATION_ID = 4711

    @Volatile
    var running = false
      private set
  }

  private var server: FileServer? = null
  private var heartbeat: Thread? = null
  private var wakeLock: PowerManager.WakeLock? = null
  private var wifiLock: WifiManager.WifiLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      stopSelf()
      return START_NOT_STICKY
    }
    val token = intent?.getStringExtra(EXTRA_TOKEN).orEmpty()
    val host = intent?.getStringExtra(EXTRA_SERVER).orEmpty()
    if (token.isEmpty() || host.isEmpty()) {
      stopSelf()
      return START_NOT_STICKY
    }
    val serverPort = intent?.getIntExtra(EXTRA_SERVER_PORT, 8088) ?: 8088
    val port = intent?.getIntExtra(EXTRA_PORT, 8777) ?: 8777
    val phoneName = intent?.getStringExtra(EXTRA_NAME) ?: "Android phone"

    goForeground()
    stopWork()
    val root = Environment.getExternalStorageDirectory()
    server = FileServer(port, token, root).also { it.start() }
    heartbeat = Thread {
      while (!Thread.currentThread().isInterrupted) {
        beat(host, serverPort, token, port, phoneName, root.path)
        try { Thread.sleep(20_000) } catch (e: InterruptedException) { break }
      }
    }.apply { isDaemon = true; this.name = "pms-heartbeat"; start() }
    acquireLocks()
    running = true
    return START_REDELIVER_INTENT // if Android kills us, restart with the same settings
  }

  override fun onDestroy() {
    stopWork()
    releaseLocks()
    running = false
    super.onDestroy()
  }

  private fun stopWork() {
    heartbeat?.interrupt()
    heartbeat = null
    server?.stop()
    server = null
  }

  private fun goForeground() {
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      nm.createNotificationChannel(NotificationChannel(CHANNEL, "Sharing", NotificationManager.IMPORTANCE_LOW).apply {
        description = "Shown while this phone shares its files with Pocket Media"
      })
    }
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    val open = packageManager.getLaunchIntentForPackage(packageName)?.let { PendingIntent.getActivity(this, 0, it, flags) }
    val stop = PendingIntent.getService(this, 1, Intent(this, HostShareService::class.java).setAction(ACTION_STOP), flags)
    val notification: Notification = NotificationCompat.Builder(this, CHANNEL)
      .setSmallIcon(android.R.drawable.stat_sys_upload)
      .setContentTitle("Sharing your phone")
      .setContentText("People in your Pocket Media session can open this phone's files")
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setContentIntent(open)
      .addAction(0, "Stop sharing", stop)
      .build()
    when {
      Build.VERSION.SDK_INT >= 34 -> startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q -> startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
      else -> startForeground(NOTIFICATION_ID, notification)
    }
  }

  private fun acquireLocks() {
    releaseLocks()
    val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
    wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "PocketMedia:sharing").apply { setReferenceCounted(false); acquire() }
    val wm = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
    @Suppress("DEPRECATION")
    val mode = if (Build.VERSION.SDK_INT >= 29) WifiManager.WIFI_MODE_FULL_LOW_LATENCY else WifiManager.WIFI_MODE_FULL_HIGH_PERF
    wifiLock = wm.createWifiLock(mode, "PocketMedia:sharing").apply { setReferenceCounted(false); acquire() }
  }

  private fun releaseLocks() {
    wakeLock?.let { if (it.isHeld) it.release() }
    wifiLock?.let { if (it.isHeld) it.release() }
    wakeLock = null
    wifiLock = null
  }

  private fun beat(host: String, serverPort: Int, token: String, port: Int, name: String, root: String) {
    try {
      val s = StatFs(root)
      val body = JSONObject()
        .put("token", token)
        .put("port", port)
        .put("name", name)
        .put("storage", JSONObject().put("total", s.totalBytes).put("free", s.availableBytes))
        .toString()
      val conn = URL("http://$host:$serverPort/agent/heartbeat").openConnection() as HttpURLConnection
      conn.requestMethod = "POST"
      conn.doOutput = true
      conn.connectTimeout = 5000
      conn.readTimeout = 5000
      conn.setRequestProperty("Content-Type", "application/json")
      conn.outputStream.use { it.write(body.toByteArray()) }
      conn.responseCode
      conn.disconnect()
    } catch (e: Exception) {
      // server unreachable (other Wi-Fi / offline): try again on the next beat
    }
  }
}
