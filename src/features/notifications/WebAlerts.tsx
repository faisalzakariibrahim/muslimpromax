import { useEffect, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { theme } from "@/lib/theme";
import { GradientButton, GlassButton } from "@/lib/glass";
import { haptic } from "@/lib/motion";
import { schedulePrayerNotifications } from "./prayerNotifications";
import { PushState, pushState, turnPushOff, turnPushOn } from "./webPush";

const WORDS: Record<PushState, string> = {
  on: "On. A notification arrives at each prayer, even when MuslimProMax is closed. It uses your phone's usual sound; tap it to hear your greeting and the adhan.",
  off: "Get a notification at each prayer when MuslimProMax is closed. Tap it to hear your greeting and the adhan.",
  blocked: "This browser is blocking notifications from MuslimProMax. Tap the icon beside the address bar, set Notifications to Allow, then come back.",
  install: "On iPhone, add MuslimProMax to your Home Screen first: in Safari tap Share, then Add to Home Screen. Open it from there and come back here.",
  unsupported: "This browser can't show notifications. While MuslimProMax is open, it still speaks at prayer time.",
};

/** The website's own alerts for when it is closed. The phone app doesn't need this. */
export function WebAlerts() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (Platform.OS === "web") pushState().then(setState, () => setState("unsupported"));
  }, []);
  if (Platform.OS !== "web" || !state) return null;

  const flip = async (on: boolean) => {
    setBusy(true);
    setError(null);
    try {
      if (on) {
        const next = await turnPushOn();
        setState(next);
        if (next === "on") {
          await schedulePrayerNotifications();
          haptic("success");
        }
      } else {
        await turnPushOff();
        setState("off");
      }
    } catch (e: any) {
      setError(e?.message ?? "That didn't work. Try again.");
      setState(await pushState().catch(() => "off" as const));
    }
    setBusy(false);
  };

  return (
    <View style={s.wrap}>
      <Text style={s.title}>When the app is closed</Text>
      <Text style={[s.text, error && { color: theme.colors.danger }]} accessibilityLiveRegion="polite">
        {error ?? WORDS[state]}
      </Text>
      {state === "off" && <GradientButton label={busy ? "Turning on…" : "Turn on notifications"} onPress={() => flip(true)} disabled={busy} />}
      {state === "on" && <GlassButton label={busy ? "Turning off…" : "Turn off notifications"} onPress={() => flip(false)} disabled={busy} />}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 10, marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: theme.colors.glassBorder },
  title: { color: theme.colors.text, fontSize: 15, fontWeight: "700" },
  text: { color: "rgba(245,247,255,0.72)", fontSize: 13.5, lineHeight: 19 },
});
