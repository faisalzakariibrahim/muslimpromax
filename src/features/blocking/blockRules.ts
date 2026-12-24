/**
 * The Android block decision, mirrored from
 * modules/screen-time/android/.../BlockRules.kt so Jest can pin the behaviour
 * (Kotlin can't be built here). The Kotlin copy is what runs on the phone;
 * change both together. Times are epoch milliseconds.
 */

export const DAY_MS = 86_400_000;

export type TimedWindow = { name: string; start: number; end: number };

export type FocusState = {
  windows: TimedWindow[];
  blocked: ReadonlySet<string>;
  armed: boolean;
  brick: boolean;
  honor: boolean;
  unlockedUntil: number;
};

export type Decision = { blocked: boolean; window?: TimedWindow; brick?: boolean };

/** Never paused, whatever the user picks (the phone adds its own launcher, dialer, SMS app and keyboards). */
export const ALWAYS_EXEMPT: ReadonlySet<string> = new Set([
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
]);

/**
 * The window covering `now`. Exact times while the schedule is current; once
 * it has run out (the app wasn't opened to re-arm) each window repeats at the
 * same time of day, like the iPhone's daily-repeating schedule.
 */
export function activeWindow(windows: TimedWindow[], now: number): TimedWindow | null {
  const valid = windows.filter((w) => w.end > w.start && w.end - w.start < DAY_MS);
  if (!valid.length) return null;
  const latestEnd = Math.max(...valid.map((w) => w.end));
  if (now < latestEnd) return valid.find((w) => now >= w.start && now < w.end) ?? null;
  for (const w of valid) {
    const days = Math.floor((now - w.start) / DAY_MS);
    const start = w.start + days * DAY_MS;
    const end = w.end + days * DAY_MS;
    if (now >= start && now < end) return { name: w.name, start, end };
  }
  return null;
}

export function decide(
  pkg: string,
  state: FocusState,
  exempt: ReadonlySet<string>,
  launchable: ReadonlySet<string>,
  now: number
): Decision {
  if (!pkg || exempt.has(pkg) || ALWAYS_EXEMPT.has(pkg)) return { blocked: false };
  if (state.brick && launchable.has(pkg)) return { blocked: true, brick: true };
  if (!state.armed || !state.blocked.has(pkg)) return { blocked: false };
  const window = activeWindow(state.windows, now);
  if (!window) return { blocked: false };
  if (now < state.unlockedUntil) return { blocked: false };
  return { blocked: true, window };
}

/** Whole minutes left, rounded up. */
export function minutesLeft(window: TimedWindow, now: number): number {
  const ms = window.end - now;
  return ms <= 0 ? 0 : Math.ceil(ms / 60_000);
}
