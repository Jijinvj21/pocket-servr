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
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class StartOptions : Record {
  @Field val token: String = ""
  @Field val server: String = ""
  @Field val serverPort: Int = 8088
  @Field val port: Int = 8777
  @Field val name: String = "Android phone"
}

/** JS API for sharing this phone's files with the Pocket Media server (Android only). */
class HostShareModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context is not available" }

  override fun definition() = ModuleDefinition {
    Name("HostShare")

    Function("hasFileAccess") { hasFileAccess() }

    // Android 11+: opens the "All files access" screen for this app. Older versions use the
    // runtime READ_EXTERNAL_STORAGE permission (requested from JS) and return false here.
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
          Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${context.packageName}"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
        true
      } catch (e: Exception) {
        false
      }
    }

    Function("isRunning") { HostShareService.running }

    Function("start") { options: StartOptions ->
      val intent = Intent(context, HostShareService::class.java)
        .putExtra(HostShareService.EXTRA_TOKEN, options.token)
        .putExtra(HostShareService.EXTRA_SERVER, options.server)
        .putExtra(HostShareService.EXTRA_SERVER_PORT, options.serverPort)
        .putExtra(HostShareService.EXTRA_PORT, options.port)
        .putExtra(HostShareService.EXTRA_NAME, options.name)
      ContextCompat.startForegroundService(context, intent)
      true
    }

    Function("stop") {
      context.stopService(Intent(context, HostShareService::class.java))
      true
    }

    Function("storage") {
      val s = StatFs(Environment.getExternalStorageDirectory().path)
      mapOf("total" to s.totalBytes.toDouble(), "free" to s.availableBytes.toDouble())
    }
  }

  private fun hasFileAccess(): Boolean =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      Environment.isExternalStorageManager()
    } else {
      ContextCompat.checkSelfPermission(context, Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED
    }
}
