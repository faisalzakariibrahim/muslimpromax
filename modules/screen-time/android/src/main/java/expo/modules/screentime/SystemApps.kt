package expo.modules.screentime

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ResolveInfo
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.Drawable
import android.os.Build
import android.provider.Settings
import android.provider.Telephony
import android.telecom.TelecomManager
import android.util.Base64
import android.view.inputmethod.InputMethodManager
import java.io.ByteArrayOutputStream

/**
 * What's installed, as far as Salah Focus needs to know. Only apps with a
 * home-screen icon are visible to us: the manifest declares a <queries> entry
 * for MAIN/LAUNCHER (and HOME, DIAL, Settings), never QUERY_ALL_PACKAGES.
 */
object SystemApps {
  private const val ICON_PX = 72

  @Suppress("DEPRECATION")
  private fun query(pm: PackageManager, intent: Intent): List<ResolveInfo> =
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        pm.queryIntentActivities(intent, PackageManager.ResolveInfoFlags.of(0L))
      } else {
        pm.queryIntentActivities(intent, 0)
      }
    } catch (e: Exception) {
      emptyList()
    }

  private fun launcherIntent() = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)

  /** Packages with a home-screen icon. */
  fun launchablePackages(context: Context): Set<String> =
    query(context.packageManager, launcherIntent()).map { it.activityInfo.packageName }.toSet()

  /**
   * Packages that are never paused: ALWAYS_EXEMPT plus this phone's own
   * launchers, dialer, SMS app, settings, keyboards and this app.
   */
  fun exemptPackages(context: Context): Set<String> {
    val pm = context.packageManager
    val out = BlockRules.ALWAYS_EXEMPT.toMutableSet()
    out += context.packageName
    query(pm, Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)).forEach { out += it.activityInfo.packageName }
    query(pm, Intent(Intent.ACTION_DIAL)).forEach { out += it.activityInfo.packageName }
    query(pm, Intent(Settings.ACTION_SETTINGS)).forEach { out += it.activityInfo.packageName }
    try {
      context.getSystemService(TelecomManager::class.java)?.defaultDialerPackage?.let { out += it }
    } catch (e: Exception) {
    }
    try {
      Telephony.Sms.getDefaultSmsPackage(context)?.let { out += it }
    } catch (e: Exception) {
    }
    out += keyboardPackages(context)
    return out
  }

  /** Enabled keyboards; their windows sit over other apps. */
  fun keyboardPackages(context: Context): Set<String> =
    try {
      context.getSystemService(InputMethodManager::class.java)?.enabledInputMethodList?.map { it.packageName }?.toSet() ?: emptySet()
    } catch (e: Exception) {
      emptySet()
    }

  /** Apps the user can choose to pause: launchable, not exempt, sorted by name. */
  fun pickableApps(context: Context, withIcons: Boolean): List<Map<String, Any>> {
    val pm = context.packageManager
    val exempt = exemptPackages(context)
    return query(pm, launcherIntent())
      .distinctBy { it.activityInfo.packageName }
      .filter { it.activityInfo.packageName !in exempt }
      .map { ri ->
        val pkg = ri.activityInfo.packageName
        val label = try { ri.loadLabel(pm).toString() } catch (e: Exception) { pkg }
        val map = mutableMapOf<String, Any>("packageName" to pkg, "label" to label)
        if (withIcons) iconBase64(ri, pm)?.let { map["icon"] = it }
        map
      }
      .sortedBy { (it["label"] as String).lowercase() }
  }

  private fun iconBase64(ri: ResolveInfo, pm: PackageManager): String? =
    try {
      val bmp = drawableToBitmap(ri.loadIcon(pm))
      val out = ByteArrayOutputStream()
      bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
      Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    } catch (e: Exception) {
      null
    }

  private fun drawableToBitmap(d: Drawable): Bitmap {
    val bmp = Bitmap.createBitmap(ICON_PX, ICON_PX, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bmp)
    d.setBounds(0, 0, ICON_PX, ICON_PX)
    d.draw(canvas)
    return bmp
  }

  @Suppress("DEPRECATION")
  fun label(context: Context, pkg: String): String =
    try {
      val pm = context.packageManager
      pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
    } catch (e: Exception) {
      pkg
    }
}
