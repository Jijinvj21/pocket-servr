package expo.modules.hostshare

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.PowerManager
import android.os.StatFs
import android.provider.Settings
import android.util.Base64
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.net.Inet4Address
import java.net.NetworkInterface
import java.security.SecureRandom

class StartOptions : Record {
  @Field val name: String = "Android phone"
  @Field val port: Int = 8777
}

/** Host mode (Xender-style): this phone serves its own files to clients on the same Wi-Fi. */
class HostShareModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context is not available" }

  override fun definition() = ModuleDefinition {
    Name("HostShare")

    Function("hasFileAccess") { hasFileAccess() }

    Function("requestFileAccess") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return@Function false
      val pkg = Uri.parse("package:${context.packageName}")
      try {
        context.startActivity(Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, pkg).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      } catch (e: Exception) {
        context.startActivity(Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
      true
    }

    Function("isIgnoringBatteryOptimizations") {
      (context.getSystemService(Context.POWER_SERVICE) as PowerManager).isIgnoringBatteryOptimizations(context.packageName)
    }

    Function("requestIgnoreBatteryOptimizations") {
      try {
        context.startActivity(
          Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${context.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
        true
      } catch (e: Exception) {
        false
      }
    }

    // Starts hosting with a fresh session key (old QR codes stop working). Returns {key, port}.
    Function("start") { options: StartOptions ->
      val bytes = ByteArray(24).also { SecureRandom().nextBytes(it) }
      val key = Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
      val intent = Intent(context, HostShareService::class.java)
        .putExtra(HostShareService.EXTRA_TOKEN, key)
        .putExtra(HostShareService.EXTRA_PORT, options.port)
        .putExtra(HostShareService.EXTRA_NAME, options.name)
      ContextCompat.startForegroundService(context, intent)
      mapOf("key" to key, "port" to options.port)
    }

    Function("stop") {
      context.stopService(Intent(context, HostShareService::class.java))
      true
    }

    Function("isRunning") { HostShareService.running }

    // Current session (to show the QR again after reopening the app), or null.
    Function("session") {
      val key = HostShareService.currentKey
      if (HostShareService.running && key != null) mapOf("key" to key, "port" to HostShareService.currentPort) else null
    }

    Function("clients") { HostShareService.clients() }

    Function("wifiAddress") { wifiAddress() }

    Function("storage") {
      val s = StatFs(Environment.getExternalStorageDirectory().path)
      mapOf("total" to s.totalBytes.toDouble(), "free" to s.availableBytes.toDouble())
    }
  }

  private fun hasFileAccess(): Boolean =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) Environment.isExternalStorageManager()
    else ContextCompat.checkSelfPermission(context, Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED

  /** This phone's IPv4 address on the Wi-Fi (or hotspot) network, for the QR code. */
  private fun wifiAddress(): String? {
    val candidates = NetworkInterface.getNetworkInterfaces()?.toList().orEmpty()
      .filter { it.isUp && !it.isLoopback }
      .sortedBy { if (it.name.startsWith("wlan") || it.name.startsWith("ap") || it.name.startsWith("swlan")) 0 else 1 }
    for (nif in candidates) {
      for (a in nif.inetAddresses) if (a is Inet4Address && a.isSiteLocalAddress) return a.hostAddress
    }
    return null
  }
}
