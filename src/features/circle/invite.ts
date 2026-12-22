import AsyncStorage from "@react-native-async-storage/async-storage";

/** Prayer Circle invites: the link, the message, and remembering an invite through sign-up. */

/** Public website that invite links open. Set EXPO_PUBLIC_WEB_URL when the domain changes. */
const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL || "https://muslimpromax.fslcbrscrt.workers.dev").replace(/\/+$/, "");

/** Pulls the code out of whatever was typed or pasted: a code, a link, or the whole message. */
export function parseInviteCode(input: string | null | undefined): string | null {
  const text = input ?? "";
  const embedded = /\/join\/([a-z0-9]{6})(?![a-z0-9])/i.exec(text) ?? /\bcode:\s*([a-z0-9]{6})(?![a-z0-9])/i.exec(text);
  const code = (embedded ? embedded[1] : text.replace(/\s/g, "")).toUpperCase();
  return /^[A-Z0-9]{6}$/.test(code) ? code : null;
}

export function inviteLink(code: string): string {
  return `${WEB_URL}/join/${code}`;
}

export function inviteMessage(circleName: string, code: string): string {
  return `Join my Prayer Circle "${circleName}" on MuslimProMax.\n\n${inviteLink(code)}\n\nOr open the Circle tab and enter this code: ${code}`;
}

export function whatsappUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

/** No number, so the person picks the contact. "?&body=" is read by both iOS and Android. */
export function smsUrl(message: string): string {
  return `sms:?&body=${encodeURIComponent(message)}`;
}

export function emailUrl(subject: string, message: string): string {
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
}

/* An invite opened before signing in is kept here until sign-up is finished. */
const KEY = "mpm.pendingInvite";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export async function savePendingInvite(code: string, now = Date.now()): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify({ code, at: now })).catch(() => {});
}

export async function clearPendingInvite(): Promise<void> {
  await AsyncStorage.removeItem(KEY).catch(() => {});
}

/** Returns the waiting invite and forgets it, so nobody is asked twice. */
export async function takePendingInvite(now = Date.now()): Promise<string | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    await clearPendingInvite();
    const { code, at } = JSON.parse(raw);
    return now - at <= MAX_AGE_MS ? parseInviteCode(code) : null;
  } catch {
    return null;
  }
}
