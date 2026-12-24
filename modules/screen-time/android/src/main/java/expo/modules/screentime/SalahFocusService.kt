package expo.modules.screentime

import android.accessibilityservice.AccessibilityService
import android.os.Handler
import android.os.Looper
import android.view.accessibility.AccessibilityEvent
import java.lang.ref.WeakReference

/**
 * Salah Focus on Android. Listens only for "a different app came to the front"
 * (TYPE_WINDOW_STATE_CHANGED) and reads nothing but that app's package name: it
 * can't read the screen (canRetrieveWindowContent=false), and nothing is stored
 * or sent anywhere. When a package the user chose comes up during a prayer
 * window, it shows BlockActivity over it.
 */
class SalahFocusService : AccessibilityService() {
  private val handler = Handler(Looper.getMainLooper())
  private lateinit var store: FocusStore

  /** The app in front, ignoring the notification shade and keyboards drawn over it. */
  private var foreground: String? = null
  private var lastBlocked: String? = null
  private var lastBlockedAt = 0L

  private var exempt: Set<String> = emptySet()
  private var launchable: Set<String> = emptySet()
  private var keyboards: Set<String> = emptySet()
  private var cachedAt = 0L

  private val tick = Runnable {
    foreground?.let { evaluate(it) }
    scheduleTick()
  }

  override fun onServiceConnected() {
    super.onServiceConnected()
    store = FocusStore(this)
    instance = WeakReference(this)
    refreshCaches(force = true)
    scheduleTick()
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (event == null || event.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
    val pkg = event.packageName?.toString() ?: return
    if (!::store.isInitialized) return
    if (pkg == packageName) {
      foreground = pkg // our own block screen or the app itself: never paused
      return
    }
    refreshCaches(force = false)
    // The notification shade or a keyboard over the current app: keep the app as "in front".
    if (pkg in TRANSIENT || pkg in keyboards) return
    foreground = pkg
    evaluate(pkg)
  }

  override fun onInterrupt() {}

  override fun onDestroy() {
    handler.removeCallbacks(tick)
    if (instance?.get() === this) instance = null
    super.onDestroy()
  }

  /** Called by the module after the schedule, selection or Brick Mode changes. */
  fun refresh() {
    refreshCaches(force = true)
    foreground?.let { evaluate(it) }
    scheduleTick()
  }

  private fun refreshCaches(force: Boolean) {
    val now = System.currentTimeMillis()
    if (!force && now - cachedAt < CACHE_MS) return
    exempt = SystemApps.exemptPackages(this)
    launchable = SystemApps.launchablePackages(this)
    keyboards = SystemApps.keyboardPackages(this)
    cachedAt = now
  }

  private fun evaluate(pkg: String) {
    val now = System.currentTimeMillis()
    val state = store.read()
    val decision = BlockRules.decide(pkg, state, exempt, launchable, now)
    if (!decision.blocked) return
    // One block screen per app launch; window-change bursts arrive within milliseconds.
    if (pkg == lastBlocked && now - lastBlockedAt < DEBOUNCE_MS) return
    lastBlocked = pkg
    lastBlockedAt = now
    // The block screen runs in its own task over the app. Its Back and "Go home"
    // both go to the home screen, so they can't land back in the paused app.
    startActivity(BlockActivity.intent(this, pkg, decision, state.honor))
  }

  /** Wakes at the next window start/end so an app already open gets covered on time. */
  private fun scheduleTick() {
    handler.removeCallbacks(tick)
    if (!::store.isInitialized) return
    val now = System.currentTimeMillis()
    val next = BlockRules.nextBoundary(store.read(), now)
    val delay = ((next ?: (now + MAX_TICK_MS)) - now).coerceIn(1_000L, MAX_TICK_MS)
    handler.postDelayed(tick, delay)
  }

  companion object {
    private const val CACHE_MS = 60_000L
    private const val DEBOUNCE_MS = 1_500L
    private const val MAX_TICK_MS = 15 * 60_000L
    private val TRANSIENT = setOf("com.android.systemui")

    @Volatile
    private var instance: WeakReference<SalahFocusService>? = null

    /** Re-checks the app in front now; a no-op when the service is off. */
    fun refreshIfRunning() {
      val s = instance?.get() ?: return
      s.handler.post { s.refresh() }
    }
  }
}
