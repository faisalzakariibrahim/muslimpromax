package expo.modules.screentime

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import android.window.OnBackInvokedDispatcher

/**
 * The full-screen pause shown over a chosen app during a prayer window (or in
 * Brick Mode). Built in code so the module needs no layout or AppCompat.
 */
class BlockActivity : Activity() {
  private val handler = Handler(Looper.getMainLooper())
  private lateinit var titleView: TextView
  private lateinit var detailView: TextView
  private lateinit var buttons: LinearLayout

  private var blockedPkg = ""
  private var windowName: String? = null
  private var windowEnd = 0L
  private var brick = false
  private var honor = true

  private val tick = object : Runnable {
    override fun run() {
      render()
      handler.postDelayed(this, 30_000L)
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    read(intent)
    setContentView(buildLayout())
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      // Android 16 no longer calls onBackPressed for apps that target it.
      onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT) { goHome(countAttempt = true) }
    }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    read(intent)
    render()
  }

  override fun onResume() {
    super.onResume()
    handler.post(tick)
  }

  override fun onPause() {
    handler.removeCallbacks(tick)
    super.onPause()
  }

  @Deprecated("Kept for Android 12 and older")
  @Suppress("DEPRECATION")
  override fun onBackPressed() {
    goHome(countAttempt = true)
  }

  private fun read(i: Intent) {
    blockedPkg = i.getStringExtra(EXTRA_PKG) ?: ""
    windowName = i.getStringExtra(EXTRA_WINDOW)
    windowEnd = i.getLongExtra(EXTRA_END, 0L)
    brick = i.getBooleanExtra(EXTRA_BRICK, false)
    honor = i.getBooleanExtra(EXTRA_HONOR, true)
  }

  private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

  private fun buildLayout(): View {
    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setBackgroundColor(BG)
      setPadding(dp(28), dp(48), dp(28), dp(48))
    }
    titleView = TextView(this).apply {
      setTextColor(TEXT)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 30f)
      typeface = Typeface.DEFAULT_BOLD
      gravity = Gravity.CENTER
      // Read first by TalkBack, and announced when the screen appears.
      accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
    }
    detailView = TextView(this).apply {
      setTextColor(DIM)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
      gravity = Gravity.CENTER
      setLineSpacing(0f, 1.25f)
      setPadding(0, dp(12), 0, dp(32))
    }
    buttons = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
    }
    root.addView(titleView)
    root.addView(detailView)
    root.addView(buttons, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
    render()
    return root
  }

  private fun render() {
    if (!::titleView.isInitialized) return
    val now = System.currentTimeMillis()
    // The window closed while this was open: nothing to pause any more.
    if (!brick && windowEnd in 1..now) {
      finish()
      return
    }
    val appName = SystemApps.label(this, blockedPkg)
    if (brick) {
      titleView.text = "Brick Mode is on"
      detailView.text = "$appName is paused until you turn Brick Mode off in MuslimProMax."
    } else {
      val prayer = prayerLabel(windowName)
      val left = BlockRules.minutesLeft(PrayerWindow(windowName ?: "", 0L, windowEnd), now)
      titleView.text = "Time for $prayer"
      detailView.text = "$left ${if (left == 1) "minute" else "minutes"} left in this prayer window.\n$appName is paused until then."
    }

    buttons.removeAllViews()
    if (!brick && honor) addButton("I prayed, unlock", GOLD, BG, filled = true) { iPrayed() }
    addButton("Open MuslimProMax", MINT, BG, filled = !(!brick && honor)) { openApp() }
    addButton("Go home", TEXT, TEXT, filled = false) { goHome(countAttempt = true) }
  }

  private fun addButton(label: String, color: Int, textColor: Int, filled: Boolean, onClick: () -> Unit) {
    val b = Button(this).apply {
      text = label
      isAllCaps = false
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
      typeface = Typeface.DEFAULT_BOLD
      setTextColor(if (filled) textColor else color)
      minHeight = dp(52)
      minimumHeight = dp(52)
      stateListAnimator = null
      background = GradientDrawable().apply {
        cornerRadius = dp(999).toFloat()
        if (filled) setColor(color) else {
          setColor(Color.TRANSPARENT)
          setStroke(dp(1), Color.argb(80, 255, 255, 255))
        }
      }
      setOnClickListener { onClick() }
    }
    val lp = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
      topMargin = dp(12)
    }
    buttons.addView(b, lp)
  }

  /** Honor mode: unlock for the rest of this window, credit the prayer, return to the app. */
  private fun iPrayed() {
    FocusStore(this).markPrayed(windowEnd, System.currentTimeMillis())
    SalahFocusService.refreshIfRunning()
    packageManager.getLaunchIntentForPackage(blockedPkg)?.let {
      it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try { startActivity(it) } catch (e: Exception) {}
    }
    finish()
  }

  /** Proof mode opens the photo check; otherwise the app's home. Apps stay paused. */
  private fun openApp() {
    val intent = if (!brick && !honor) {
      Intent(Intent.ACTION_VIEW, Uri.parse("muslimpromax://verify")).setPackage(packageName)
    } else {
      packageManager.getLaunchIntentForPackage(packageName)
    }
    intent?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    try {
      if (intent != null) startActivity(intent)
    } catch (e: Exception) {
      packageManager.getLaunchIntentForPackage(packageName)?.let { startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    }
    finish()
  }

  private fun goHome(countAttempt: Boolean) {
    if (countAttempt) FocusStore(this).bumpBypass()
    val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    try { startActivity(home) } catch (e: Exception) {}
    finish()
  }

  companion object {
    private const val EXTRA_PKG = "mpm.pkg"
    private const val EXTRA_WINDOW = "mpm.window"
    private const val EXTRA_END = "mpm.windowEnd"
    private const val EXTRA_BRICK = "mpm.brick"
    private const val EXTRA_HONOR = "mpm.honor"

    private val BG = Color.parseColor("#070A12")
    private val TEXT = Color.parseColor("#F5F7FF")
    private val DIM = Color.argb(184, 245, 247, 255)
    private val GOLD = Color.parseColor("#F4CD7E")
    private val MINT = Color.parseColor("#3DDC97")

    fun prayerLabel(name: String?): String = when (name) {
      null, "" -> "salah"
      else -> name.replaceFirstChar { it.uppercase() }
    }

    fun intent(context: Context, pkg: String, decision: Decision, honor: Boolean): Intent =
      Intent(context, BlockActivity::class.java)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        .putExtra(EXTRA_PKG, pkg)
        .putExtra(EXTRA_WINDOW, decision.window?.name)
        .putExtra(EXTRA_END, decision.window?.end ?: 0L)
        .putExtra(EXTRA_BRICK, decision.brick)
        .putExtra(EXTRA_HONOR, honor)
  }
}
