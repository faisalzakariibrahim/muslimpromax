import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Streak badges. Each shows once per user, the first time the streak reaches it.
 * Pure helpers up top; storage at the bottom.
 */
export type Badge = { days: number; ar: string; title: string; line: string };

export const BADGES: Badge[] = [
  {
    days: 30,
    ar: "ثابت",
    title: "Steadfast",
    line: "30 days of salah, every prayer logged. The most beloved deeds are the consistent ones, even if small.",
  },
];

/** The highest badge this streak has earned that hasn't been seen yet. */
export function newBadge(streak: number, seen: number[]): Badge | null {
  const earned = BADGES.filter((b) => streak >= b.days && !seen.includes(b.days));
  return earned.length ? earned[earned.length - 1] : null;
}

export function badgeFor(days: number): Badge | null {
  return BADGES.find((b) => b.days === days) ?? null;
}

const key = (uid: string) => `mpm.badges.seen.${uid}`;

export async function seenBadges(uid: string): Promise<number[]> {
  try {
    const raw = await AsyncStorage.getItem(key(uid));
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((n) => typeof n === "number") : [];
  } catch {
    return [];
  }
}

export async function markBadgeSeen(uid: string, days: number): Promise<void> {
  const seen = await seenBadges(uid);
  if (!seen.includes(days)) await AsyncStorage.setItem(key(uid), JSON.stringify([...seen, days]));
}
