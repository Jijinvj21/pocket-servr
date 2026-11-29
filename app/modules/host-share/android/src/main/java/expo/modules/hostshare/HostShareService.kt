package expo.modules.hostshare

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.net.wifi.WifiManager
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat

/**
 * Foreground service that keeps this phone's file server running while hosting, with a
 * persistent notification and a Stop action. Clients connect directly on the same Wi-Fi.
 */
class HostShareService : Service() {
  companion object {
    const val EXTRA_TOKEN = "token"
    const val EXTRA_PORT = "port"
    const val EXTRA_NAME = "name"
    private const val ACTION_STOP = "expo.modules.hostshare.STOP"
    private const val CHANNEL = "pocket_media_sharing"
    private const val NOTIFICATION_ID = 4711

    @Volatile var running = false
      private set
    @Volatile var currentKey: String? = null
      private set
    @Volatile var currentPort: Int = 8777
      private set
    @Volatile private var server: FileServer? = null

    fun clients(): List<Map<String, Any>> = server?.clients() ?: emptyList()
  }

  private var wakeLock: PowerManager.WakeLock? = null
  private var wifiLock: WifiManager.WifiLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      stopSelf()
      return START_NOT_STICKY
    }
    val token = intent?.getStringExtra(EXTRA_TOKEN).orEmpty()
    if (token.isEmpty()) {
      stopSelf()
      return START_NOT_STICKY
    }
    val port = intent?.getIntExtra(EXTRA_PORT, 8777) ?: 8777
    val hostName = intent?.getStringExtra(EXTRA_NAME) ?: "Android phone"

    goForeground()
    server?.stop()
    server = FileServer(port, token, Environment.getExternalStorageDirectory(), hostName) { battery() }.also { it.start() }
    currentKey = token
    currentPort = port
    acquireLocks()
    running = true
    return START_REDELIVER_INTENT
  }

  override fun onDestroy() {
    server?.stop()
    server = null
    currentKey = null
    releaseLocks()
    running = false
    super.onDestroy()
  }

  /** Battery level (0-100) and charging state from the sticky system broadcast. */
  private fun battery(): Pair<Int, Boolean> {
    val i = registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED)) ?: return Pair(-1, false)
    val level = i.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
    val scale = i.getIntExtra(BatteryManager.EXTRA_SCALE, 100)
    val status = i.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
    val charging = status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL
    return Pair(if (level >= 0 && scale > 0) level * 100 / scale else -1, charging)
  }

  private fun goForeground() {
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      nm.createNotificationChannel(NotificationChannel(CHANNEL, "Hosting", NotificationManager.IMPORTANCE_LOW).apply {
        description = "Shown while this phone shares its files"
      })
    }
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    val open = packageManager.getLaunchIntentForPackage(packageName)?.let { PendingIntent.getActivity(this, 0, it, flags) }
    val stop = PendingIntent.getService(this, 1, Intent(this, HostShareService::class.java).setAction(ACTION_STOP), flags)
    val notification: Notification = NotificationCompat.Builder(this, CHANNEL)
      .setSmallIcon(android.R.drawable.stat_sys_upload)
      .setContentTitle("Hosting")
      .setContentText("Phones that scanned your code can open this phone's files")
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setContentIntent(open)
      .addAction(0, "Stop hosting", stop)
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
    wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "PocketMedia:hosting").apply { setReferenceCounted(false); acquire() }
    val wm = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
    @Suppress("DEPRECATION")
    val mode = if (Build.VERSION.SDK_INT >= 29) WifiManager.WIFI_MODE_FULL_LOW_LATENCY else WifiManager.WIFI_MODE_FULL_HIGH_PERF
    wifiLock = wm.createWifiLock(mode, "PocketMedia:hosting").apply { setReferenceCounted(false); acquire() }
  }

  private fun releaseLocks() {
    wakeLock?.let { if (it.isHeld) it.release() }
    wifiLock?.let { if (it.isHeld) it.release() }
    wakeLock = null
    wifiLock = null
  }
}
