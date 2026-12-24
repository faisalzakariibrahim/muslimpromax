package expo.modules.screentime

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

/**
 * Salah Focus state on this phone, in one private SharedPreferences file. The
 * app writes it and the accessibility service reads it, so blocking carries on
 * while the app is closed. Nothing here leaves the device.
 */
class FocusStore(context: Context) {
  private val prefs: SharedPreferences =
    context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

  fun read(): FocusState = FocusState(
    windows = windows(),
    blocked = blocked(),
    armed = prefs.getBoolean(ARMED, false),
    brick = prefs.getBoolean(BRICK, false),
    honor = prefs.getBoolean(HONOR, true),
    unlockedUntil = prefs.getLong(UNLOCKED_UNTIL, 0L),
  )

  fun windows(): List<PrayerWindow> {
    val raw = prefs.getString(WINDOWS, null) ?: return emptyList()
    return try {
      val arr = JSONArray(raw)
      (0 until arr.length()).map { i ->
        val o = arr.getJSONObject(i)
        PrayerWindow(o.getString("name"), o.getLong("start"), o.getLong("end"))
      }
    } catch (e: Exception) {
      emptyList()
    }
  }

  fun setSchedule(windows: List<PrayerWindow>) {
    val arr = JSONArray()
    windows.forEach { arr.put(JSONObject().put("name", it.name).put("start", it.start).put("end", it.end)) }
    prefs.edit().putString(WINDOWS, arr.toString()).putBoolean(ARMED, true).apply()
  }

  fun stop() {
    prefs.edit().remove(WINDOWS).putBoolean(ARMED, false).putLong(UNLOCKED_UNTIL, 0L).apply()
  }

  fun blocked(): Set<String> {
    val raw = prefs.getString(BLOCKED, null) ?: return emptySet()
    return try {
      val arr = JSONArray(raw)
      (0 until arr.length()).map { arr.getString(it) }.toSet()
    } catch (e: Exception) {
      emptySet()
    }
  }

  fun setBlocked(packages: Collection<String>) {
    val arr = JSONArray()
    packages.toSortedSet().forEach { arr.put(it) }
    prefs.edit().putString(BLOCKED, arr.toString()).apply()
  }

  fun setHonor(honor: Boolean) = prefs.edit().putBoolean(HONOR, honor).apply()
  fun setBrick(on: Boolean) = prefs.edit().putBoolean(BRICK, on).apply()
  fun unlockUntil(at: Long) = prefs.edit().putLong(UNLOCKED_UNTIL, at).apply()

  /** "I prayed" on the block screen (Honor mode): unlock for the rest of the window, credit the prayer. */
  fun markPrayed(windowEnd: Long, nowMs: Long) {
    prefs.edit()
      .putLong(UNLOCKED_UNTIL, windowEnd)
      .putInt(RESIST, prefs.getInt(RESIST, 0) + 1)
      .putLong(PRAYED_PENDING, nowMs / 1000)
      .apply()
  }

  fun bumpBypass() = prefs.edit().putInt(BYPASS, prefs.getInt(BYPASS, 0) + 1).apply()

  fun counters(): Map<String, Number> = mapOf(
    "bypass" to prefs.getInt(BYPASS, 0),
    "resist" to prefs.getInt(RESIST, 0),
    // Android can't see time spent inside other apps without usage access,
    // which this feature doesn't ask for, so this stays 0.
    "blockedSeconds" to 0,
  )

  /** Unix seconds of an "I prayed" tap the app hasn't credited yet, then forgets it. 0 if none. */
  fun consumePrayedPending(): Long {
    val ts = prefs.getLong(PRAYED_PENDING, 0L)
    if (ts > 0) prefs.edit().remove(PRAYED_PENDING).apply()
    return ts
  }

  companion object {
    const val FILE = "mpm.salahFocus"
    private const val WINDOWS = "windows"
    private const val BLOCKED = "blockedPackages"
    private const val ARMED = "armed"
    private const val BRICK = "brick"
    private const val HONOR = "honorMode"
    private const val UNLOCKED_UNTIL = "unlockedUntil"
    private const val RESIST = "count.resist"
    private const val BYPASS = "count.bypass"
    private const val PRAYED_PENDING = "prayedPending"
  }
}
