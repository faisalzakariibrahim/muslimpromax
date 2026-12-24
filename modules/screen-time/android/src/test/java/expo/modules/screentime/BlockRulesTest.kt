package expo.modules.screentime

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Mirrors src/features/blocking/__tests__/blockRules.test.ts. */
class BlockRulesTest {
  private val min = 60_000L
  private val t0 = 1_800_000_000_000L
  private val dhuhr = PrayerWindow("dhuhr", t0, t0 + 25 * min)
  private val asr = PrayerWindow("asr", t0 + 200 * min, t0 + 225 * min)
  private val armed = FocusState(windows = listOf(dhuhr, asr), blocked = setOf("com.insta"), armed = true)

  private fun decide(pkg: String, s: FocusState, now: Long) =
    BlockRules.decide(pkg, s, setOf("com.flicktek.muslimpromax"), setOf("com.insta", "com.game"), now)

  @Test fun blocksChosenAppInsideWindow() {
    val d = decide("com.insta", armed, t0 + 5 * min)
    assertTrue(d.blocked)
    assertEquals("dhuhr", d.window?.name)
  }

  @Test fun allowsOutsideWindowAndUnchosenApps() {
    assertFalse(decide("com.insta", armed, t0 + 30 * min).blocked)
    assertFalse(decide("com.game", armed, t0 + 5 * min).blocked)
    assertFalse(decide("com.insta", armed.copy(armed = false), t0 + 5 * min).blocked)
  }

  @Test fun neverBlocksExemptPackages() {
    val s = armed.copy(blocked = setOf("com.android.settings", "com.flicktek.muslimpromax"), brick = true)
    assertFalse(decide("com.android.settings", s, t0 + 5 * min).blocked)
    assertFalse(decide("com.flicktek.muslimpromax", s, t0 + 5 * min).blocked)
  }

  @Test fun unlockLastsUntilWindowEnd() {
    val s = armed.copy(unlockedUntil = dhuhr.end)
    assertFalse(decide("com.insta", s, t0 + 5 * min).blocked)
    assertTrue(decide("com.insta", s, asr.start + min).blocked)
  }

  @Test fun brickBlocksLaunchableAppsAnyTime() {
    val s = FocusState(brick = true)
    assertTrue(decide("com.game", s, t0).blocked)
    assertTrue(decide("com.game", s, t0).brick)
    assertFalse(decide("com.background.only", s, t0).blocked)
  }

  @Test fun staleScheduleRepeatsDaily() {
    val nextDay = t0 + BlockRules.DAY_MS + 10 * min
    val w = BlockRules.activeWindow(listOf(dhuhr, asr), nextDay)
    assertEquals("dhuhr", w?.name)
    assertEquals(dhuhr.end + BlockRules.DAY_MS, w?.end)
    assertNull(BlockRules.activeWindow(listOf(dhuhr, asr), nextDay + 60 * min))
  }

  @Test fun minutesLeftRoundsUp() {
    assertEquals(25, BlockRules.minutesLeft(dhuhr, t0))
    assertEquals(1, BlockRules.minutesLeft(dhuhr, dhuhr.end - 1))
    assertEquals(0, BlockRules.minutesLeft(dhuhr, dhuhr.end))
  }

  @Test fun readsEnabledServicesSetting() {
    val cls = "expo.modules.screentime.SalahFocusService"
    assertTrue(BlockRules.isServiceEnabled("com.other/.A:com.app/$cls", "com.app", cls))
    assertFalse(BlockRules.isServiceEnabled("com.other/.A", "com.app", cls))
    assertFalse(BlockRules.isServiceEnabled(null, "com.app", cls))
  }
}
