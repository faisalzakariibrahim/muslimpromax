package expo.modules.screentime

/** One prayer window, in epoch milliseconds. [end] is exclusive. */
data class PrayerWindow(val name: String, val start: Long, val end: Long)

/** Everything the decision needs, read from SharedPreferences by [FocusStore]. */
data class FocusState(
  val windows: List<PrayerWindow> = emptyList(),
  val blocked: Set<String> = emptySet(),
  val armed: Boolean = false,
  val brick: Boolean = false,
  val honor: Boolean = true,
  /** "I prayed" (or a verified photo) unlocks until this time. */
  val unlockedUntil: Long = 0L,
)

/** Why a package was paused. [window] is null for Brick Mode. */
data class Decision(val blocked: Boolean, val window: PrayerWindow? = null, val brick: Boolean = false) {
  companion object {
    val ALLOW = Decision(false)
  }
}

/**
 * The rules for "is this app paused right now?", kept free of Android classes
 * so they run in plain JVM tests (src/test). src/features/blocking/blockRules.ts
 * mirrors them for the Jest suite; change both together.
 */
object BlockRules {
  const val DAY_MS = 86_400_000L

  /**
   * Never paused, whatever the user picks: this app, launchers, phone, messages,
   * settings, the permission screens and emergency/system UI. The service adds
   * the phone's own default launcher, dialer, SMS app and keyboards at runtime.
   */
  val ALWAYS_EXEMPT: Set<String> = setOf(
    "android",
    "com.android.systemui",
    "com.android.settings",
    "com.android.phone",
    "com.android.server.telecom",
    "com.android.dialer",
    "com.google.android.dialer",
    "com.samsung.android.dialer",
    "com.android.incallui",
    "com.samsung.android.incallui",
    "com.android.contacts",
    "com.google.android.contacts",
    "com.android.mms",
    "com.google.android.apps.messaging",
    "com.samsung.android.messaging",
    "com.android.emergency",
    "com.google.android.apps.safetyhub",
    "com.samsung.android.emergency",
    "com.android.cellbroadcastreceiver",
    "com.google.android.cellbroadcastreceiver",
    "com.android.permissioncontroller",
    "com.google.android.permissioncontroller",
    "com.android.packageinstaller",
    "com.google.android.packageinstaller",
    "com.android.launcher",
    "com.android.launcher3",
    "com.google.android.apps.nexuslauncher",
    "com.sec.android.app.launcher",
    "com.google.android.inputmethod.latin",
    "com.samsung.android.honeyboard",
  )

  /**
   * The window covering [now], or null. While the stored schedule is current the
   * exact times are used. If the app hasn't re-armed since the last window ended
   * (it wasn't opened), each window repeats at the same time of day, as the
   * iPhone's daily-repeating schedule does, until the app re-arms.
   */
  fun activeWindow(windows: List<PrayerWindow>, now: Long): PrayerWindow? {
    val valid = windows.filter { it.end > it.start && it.end - it.start < DAY_MS }
    if (valid.isEmpty()) return null
    val latestEnd = valid.maxOf { it.end }
    if (now < latestEnd) return valid.firstOrNull { now >= it.start && now < it.end }
    for (w in valid) {
      val days = (now - w.start) / DAY_MS
      val start = w.start + days * DAY_MS
      val end = w.end + days * DAY_MS
      if (now >= start && now < end) return PrayerWindow(w.name, start, end)
    }
    return null
  }

  /**
   * Should [pkg] be covered by the block screen at [now]?
   * [exempt] is ALWAYS_EXEMPT plus the phone's own launcher, dialer, SMS app,
   * keyboards and this app. [launchable] (apps with a home-screen icon) limits
   * Brick Mode to real apps, never background or system packages.
   */
  fun decide(pkg: String, state: FocusState, exempt: Set<String>, launchable: Set<String>, now: Long): Decision {
    if (pkg.isEmpty() || pkg in exempt || pkg in ALWAYS_EXEMPT) return Decision.ALLOW
    if (state.brick && pkg in launchable) return Decision(true, brick = true)
    if (!state.armed || pkg !in state.blocked) return Decision.ALLOW
    val window = activeWindow(state.windows, now) ?: return Decision.ALLOW
    if (now < state.unlockedUntil) return Decision.ALLOW
    return Decision(true, window = window)
  }

  /** Whole minutes left in [window], rounded up, never below 1 while it's open. */
  fun minutesLeft(window: PrayerWindow, now: Long): Int {
    val ms = window.end - now
    if (ms <= 0) return 0
    return ((ms + 59_999) / 60_000).toInt()
  }

  /** The next time the decision could change by itself (a window opening or closing, an unlock ending). */
  fun nextBoundary(state: FocusState, now: Long): Long? {
    val times = mutableListOf<Long>()
    for (w in state.windows) {
      if (w.start > now) times += w.start
      if (w.end > now) times += w.end
    }
    activeWindow(state.windows, now)?.let { if (it.end > now) times += it.end }
    if (state.unlockedUntil > now) times += state.unlockedUntil
    return times.minOrNull()
  }

  /**
   * Is our service in Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES? The value
   * is "pkg/cls:pkg/cls" and a class may be written short (".Cls"), so compare
   * the expanded form.
   */
  fun isServiceEnabled(setting: String?, pkg: String, cls: String): Boolean {
    if (setting.isNullOrBlank()) return false
    return setting.split(':').any { entry ->
      val parts = entry.trim().split('/')
      if (parts.size != 2) return@any false
      val p = parts[0]
      val c = if (parts[1].startsWith(".")) p + parts[1] else parts[1]
      p.equals(pkg, ignoreCase = true) && c.equals(cls, ignoreCase = true)
    }
  }
}
