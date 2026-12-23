/* Prayer alerts for the website when it is closed.
 *
 * The push itself carries nothing: it only wakes this script, which reads the
 * name and the coming prayer times the app saved in this browser. So the push
 * services never see who it is for or which prayer it is. */
"use strict";
const LABEL = { fajr: "Fajr", dhuhr: "Dhuhr", asr: "Asr", maghrib: "Maghrib", isha: "Isha" };

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

async function currentAlert() {
  const cache = await caches.open("mpm-alerts");
  const hit = await cache.match("/__alerts");
  const saved = hit ? await hit.json() : null;
  if (!saved) return {};
  const now = Date.now();
  // The latest one that is due. A push can come a few seconds early.
  const due = saved.alerts.filter((a) => a.at <= now + 30_000 && a.at > now - 30 * 60_000);
  return { name: saved.name, alert: due[due.length - 1] };
}

function words({ name, alert }) {
  if (!alert) return { title: "It's time to pray", body: "Pause and pray. Tap to open MuslimProMax.", url: "/" };
  const prayer = LABEL[alert.prayer];
  if (alert.kind === "reminder") {
    return { title: `${prayer} is in ${alert.minutes} minutes`, body: "Wrap up and get ready.", url: "/" };
  }
  return {
    title: name ? `${name}, it's time for ${prayer}` : `It's time for ${prayer}`,
    body: "Tap to hear your greeting and the adhan.",
    url: `/prayer-time?prayer=${alert.prayer}`,
  };
}

self.addEventListener("push", (e) => {
  e.waitUntil(
    (async () => {
      const w = words(await currentAlert().catch(() => ({})));
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // Browsers insist on a notification for every push. If the app is on
      // screen it speaks for itself, so this one makes no sound.
      const silent = windows.some((c) => c.visibilityState === "visible");
      await self.registration.showNotification(w.title, {
        body: w.body,
        icon: "/icon-192.png",
        badge: "/badge-96.png",
        tag: "prayer",
        renotify: !silent,
        silent,
        data: { url: w.url },
      });
    })()
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = e.notification.data?.url || "/";
  e.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((c) => "navigate" in c);
      if (!open) return self.clients.openWindow(url);
      await open.focus();
      return open.navigate(url).catch(() => self.clients.openWindow(url));
    })()
  );
});
