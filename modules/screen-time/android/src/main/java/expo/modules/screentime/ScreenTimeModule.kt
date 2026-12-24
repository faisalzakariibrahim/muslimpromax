package expo.modules.screentime

import android.content.Context
import android.content.Intent
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

/** A prayer window from JS. Android uses the epoch times; iOS uses hour/minute. */
class WindowRecord : Record {
  @Field val name: String = ""
  @Field val startAt: Double = 0.0
  @Field val endAt: Double = 0.0
}

/**
 * Android half of the ScreenTime module (iOS uses Apple's Screen Time). Same JS
 * surface as iOS, plus the app list and selection, which Android keeps in JS.
 * All state lives in [FocusStore]; [SalahFocusService] enforces it.
 */
class ScreenTimeModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext)

  private val store get() = FocusStore(context)

  private fun serviceEnabled(): Boolean {
    val setting = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES)
    return BlockRules.isServiceEnabled(setting, context.packageName, SalahFocusService::class.java.name)
  }

  private fun status() = if (serviceEnabled()) "approved" else "notDetermined"

  private fun summary(): Map<String, Int> =
    mapOf("applications" to store.blocked().size, "categories" to 0, "webDomains" to 0)

  override fun definition() = ModuleDefinition {
    Name("ScreenTime")

    Function("isSupported") { true }

    /** "approved" once the Salah Focus accessibility service is switched on. */
    Function("authorizationStatus") { status() }

    /**
     * Opens Accessibility settings. The app must show its disclosure and get an
     * "Agree" first (Google Play policy); JS enforces that before calling here.
     * Resolves straight away with the current status: the user returns later.
     */
    AsyncFunction("requestAuthorization") {
      val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
      status()
    }

    /** Android picks apps in JS (listLaunchableApps + setBlockedPackages); this just reports the count. */
    AsyncFunction("presentPicker") { summary() }

    Function("getSelectionSummary") { summary() }

    /** Apps with a home-screen icon the user may pause, with a small PNG icon (base64) each. */
    AsyncFunction("listLaunchableApps") { withIcons: Boolean ->
      SystemApps.pickableApps(context, withIcons)
    }

    Function("getBlockedPackages") { store.blocked().toList().sorted() }

    Function("setBlockedPackages") { packages: List<String> ->
      val exempt = SystemApps.exemptPackages(context)
      store.setBlocked(packages.filter { it.isNotBlank() && it !in exempt })
      SalahFocusService.refreshIfRunning()
      store.blocked().size
    }

    Function("setHonorMode") { honor: Boolean ->
      store.setHonor(honor)
    }

    /** Stores the windows (epoch ms) and arms. Returns how many are still to come or open now. */
    Function("startSalahFocus") { windows: List<WindowRecord> ->
      val list = windows
        .map { PrayerWindow(it.name, it.startAt.toLong(), it.endAt.toLong()) }
        .filter { it.end > it.start }
      store.setSchedule(list)
      SalahFocusService.refreshIfRunning()
      val now = System.currentTimeMillis()
      list.count { it.end > now }
    }

    Function("stopSalahFocus") {
      store.stop()
      SalahFocusService.refreshIfRunning()
    }

    /** Brick Mode on: every app with a home-screen icon pauses, except the exempt ones. */
    Function("shieldNow") {
      store.setBrick(true)
      SalahFocusService.refreshIfRunning()
    }

    /**
     * Brick Mode off, and the current prayer window unlocked (a verified prayer
     * photo calls this, as the iPhone's shield clears).
     */
    Function("clearShield") {
      store.setBrick(false)
      val now = System.currentTimeMillis()
      BlockRules.activeWindow(store.windows(), now)?.let { store.unlockUntil(it.end) }
      SalahFocusService.refreshIfRunning()
    }

    Function("readCounters") { store.counters() }

    Function("consumePrayedPending") { store.consumePrayedPending().toDouble() }

    /** What's saved, so the Focus screen shows the truth after a restart. */
    Function("getFocusState") {
      val s = store.read()
      mapOf("armed" to s.armed, "brick" to s.brick, "honor" to s.honor)
    }
  }
}
