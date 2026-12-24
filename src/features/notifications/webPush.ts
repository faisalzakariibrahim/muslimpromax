/**
 * Prayer notifications from the website, for when it is closed. The server
 * gets this browser's notification address and the times to wake it, nothing
 * else; the name and the prayers stay in the browser (see public/sw.js).
 */
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "../../lib/supabase";
import type { PlannedNote } from "./plan";

/** "install": iPhones allow it only once the site is on the Home Screen. */
export type PushState = "on" | "off" | "blocked" | "install" | "unsupported";

const WANTED = "mpm.webPush";
const web = Platform.OS === "web" && typeof navigator !== "undefined";
const supported = () => web && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const iPhone = () => web && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

async function subscription(): Promise<PushSubscription | null> {
  if (!supported()) return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

export async function pushState(): Promise<PushState> {
  if (!supported()) return iPhone() ? "install" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission !== "granted") return "off";
  return (await AsyncStorage.getItem(WANTED)) === "1" && (await subscription()) ? "on" : "off";
}

/** Asks the browser, then subscribes. Call from a tap. The caller sets the alerts next. */
export async function turnPushOn(): Promise<PushState> {
  if (!supported()) return pushState();
  if ((await Notification.requestPermission()) !== "granted") return pushState();
  await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
  const reg = await navigator.serviceWorker.ready;
  if (!(await reg.pushManager.getSubscription())) {
    const { data, error } = await supabase.functions.invoke("prayer-push", { method: "GET" });
    if (error || !data?.key) throw new Error("Couldn't turn on notifications. Check your connection and try again.");
    const key = Uint8Array.from(atob(data.key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  }
  await AsyncStorage.setItem(WANTED, "1");
  return "on";
}

/** Stops them here and forgets the times. Safe to call when they were never on. */
export async function turnPushOff(): Promise<void> {
  if (!web) return;
  await AsyncStorage.removeItem(WANTED);
  if ("caches" in window) await caches.delete("mpm-alerts");
  const sub = await subscription();
  if (!sub) return;
  await supabase.rpc("remove_push_device", { endpoint: sub.endpoint });
  await sub.unsubscribe();
}

/** Saves the coming alerts for this browser. Does nothing while notifications are off. */
export async function savePushAlerts(plan: PlannedNote[], name: string, minutes: number): Promise<number> {
  if ((await pushState()) !== "on") return 0;
  const sub = (await subscription())!;
  const alerts = plan.map((n) => ({ at: n.at.getTime(), prayer: n.name, kind: n.kind, minutes }));
  await (await caches.open("mpm-alerts")).put("/__alerts", new Response(JSON.stringify({ name, alerts })));
  const { error } = await supabase.rpc("save_push_alerts", { endpoint: sub.endpoint, alerts: plan.map((n) => n.at.toISOString()) });
  if (error) throw error;
  return plan.length;
}
