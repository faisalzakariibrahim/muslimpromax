import { supabase } from "../../lib/supabase";
import { postToFeed, myCircles } from "../circle/circle";
import type { PrayerName } from "../../lib/prayerTimes";
import { isoDay } from "./streak";

export type PrayerStatus = "on_time" | "late" | "qada" | "missed";
export type VerifyMethod = "honor" | "proof_ai" | "manual";

function localDate(d = new Date()): string {
  return isoDay(d);
}

/** The device's IANA timezone ("Asia/Dubai"), so the server's day matches the person's. */
export function deviceTimeZone(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof tz === "string" && tz.length > 0 && tz.length <= 64 ? tz : null;
  } catch {
    return null;
  }
}

/** What the server kept: it decides late vs on time and whether Proof Mode counted. */
export type LoggedPrayer = {
  id: string;
  status: PrayerStatus;
  verified: boolean;
  local_date: string;
  current_streak: number;
  noor_score: number;
};

/** Arguments for the log_prayer RPC. Pure, so it can be tested. */
export function logPrayerParams(
  opts: { name: PrayerName; scheduledAt: Date; status: PrayerStatus; method: VerifyMethod },
  now = new Date(),
  tz: string | null = deviceTimeZone()
) {
  return {
    p_name: opts.name,
    p_status: opts.status,
    p_scheduled_at: opts.scheduledAt.toISOString(),
    p_local_date: localDate(now),
    // "manual" is not for the app; the server refuses it.
    p_method: opts.method === "proof_ai" ? "proof_ai" : "honor",
    p_tz: tz,
  };
}

/**
 * Record a prayer through the server (log_prayer RPC). The server checks the
 * day (today or yesterday only), clamps "on time" to 30 minutes after the
 * start by its own clock, keeps an existing log as it was, and counts Proof
 * Mode only if verify-prayer passed a photo in the last 15 minutes. Logging
 * twice is safe.
 */
export async function logPrayer(opts: {
  name: PrayerName;
  scheduledAt: Date;
  status: PrayerStatus;
  method: VerifyMethod;
  /** What the app believes; the server has the final say (see the result). */
  verified?: boolean;
  /**
   * Broadcast on-time prayers to the user's circles right away (default).
   * Pass false when the UI asks first (the celebration's "Share" toggle) and
   * call `sharePrayer` once the user decides.
   */
  share?: boolean;
}): Promise<LoggedPrayer> {
  const { data, error } = await supabase.rpc("log_prayer", logPrayerParams(opts));
  if (error) throw error;
  const row = (Array.isArray(data) ? data[0] : data) as LoggedPrayer | undefined;
  if (!row) throw new Error("The prayer wasn't saved. Try again.");

  // Broadcast on-time prayers to every circle (shared accountability).
  if (row.status === "on_time" && opts.share !== false) {
    await sharePrayer(opts.name, "on_time", row.verified);
  }
  return row;
}

/**
 * Post a logged prayer to every circle the user belongs to. On-time prayers use
 * the `prayed_on_time` kind (it powers the weekly challenge); late ones are
 * shared as `prayed_late` so the circle still sees the effort.
 */
export async function sharePrayer(name: PrayerName, status: PrayerStatus, verified = false) {
  if (status !== "on_time" && status !== "late") return;
  const kind = status === "on_time" ? "prayed_on_time" : "prayed_late";
  const circles = await myCircles().catch(() => []);
  for (const c of circles) {
    await postToFeed(c.id, kind, { prayer: name, verified }).catch(() => {});
  }
}

export async function todaysPrayers() {
  const { data: u } = await supabase.auth.getUser();
  const { data } = await supabase
    .from("prayers")
    .select("*")
    .eq("user_id", u.user!.id)
    .eq("local_date", localDate());
  return data ?? [];
}

/**
 * The streak, worked out by the server from the prayer log (my_stats RPC):
 *  - a day counts if >= 4 of 5 prayers were logged (one miss forgiven),
 *  - days inside a Period Pause are skipped (neither break nor count).
 * The rule is the same as streakFromDays in streak.ts. The app no longer
 * writes the streak; circle-mates see the server's number.
 */
export async function recomputeStreak(): Promise<number> {
  const { data, error } = await supabase.rpc("my_stats");
  if (error) throw error;
  const row = (Array.isArray(data) ? data[0] : data) as { current_streak?: number } | undefined;
  return row?.current_streak ?? 0;
}

/**
 * Is Period Pause on? Read from the owner-only pauses table. It used to be
 * copied to the profile, which circle members' apps are allowed to read.
 */
export async function isPaused(): Promise<boolean> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return false;
  const { data, error } = await supabase
    .from("streak_pauses")
    .select("id")
    .eq("user_id", u.user.id)
    .is("end_date", null)
    .limit(1);
  if (error) throw error;
  return !!data?.length;
}

/** Period Pause — hold the streak, silence reminders, no guilt. */
export async function startPeriodPause() {
  const { data: u } = await supabase.auth.getUser();
  const { error } = await supabase.from("streak_pauses").insert({
    user_id: u.user!.id,
    start_date: localDate(),
    reason: "menses",
  });
  // 23505: a pause is already on (the server allows one at a time). That's the goal.
  if (error && (error as { code?: string }).code !== "23505") throw error;
}

export async function endPeriodPause() {
  const { data: u } = await supabase.auth.getUser();
  const { error } = await supabase
    .from("streak_pauses")
    .update({ end_date: localDate() })
    .eq("user_id", u.user!.id)
    .is("end_date", null);
  if (error) throw error;
}
