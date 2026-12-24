/**
 * Full-screen prayer moment, opened by tapping a prayer-time alert (or by
 * itself when a prayer begins while the app is open). Greets the person by
 * name and plays the full adhan for that prayer, then offers "I prayed" or
 * Proof Mode. iOS doesn't let apps take over the lock screen, so the alert
 * itself is a time-sensitive notification and this page is the full-screen part.
 */
import { leave } from "@/lib/leave";
import { useTopPad } from "@/lib/insets";
import { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import Animated, { FadeIn, FadeInDown, ZoomIn } from "react-native-reanimated";
import { theme } from "@/lib/theme";
import { fonts, Icon } from "@/lib/ui";
import { NightSky } from "@/lib/NightSky";
import { GlassButton, GradientButton } from "@/lib/glass";
import { Breathe, haptic, Pulse } from "@/lib/motion";
import { PRAYER_AR, PRAYER_LABEL } from "@/lib/skin";
import { PrayerName, PRAYERS } from "@/lib/prayerTimes";
import { NoorLantern } from "@/features/companion/NoorLantern";
import { getPrayerSettings } from "@/features/prayer/prayerSettings";
import { fullAdhan, reciterFor, RECITERS, stopAdhan } from "@/features/prayer/adhanAudio";
import { getNotificationPrefs } from "@/features/notifications/prefs";
import { greetingFor } from "@/features/notifications/voice";
import { Sound, speak } from "@/lib/speaker";
import { creditPrayer } from "@/features/notifications/useNotificationRouting";
import type { ReciterId } from "@/features/prayer/prayerSettings";

export default function PrayerTime() {
  const topPad = useTopPad(80);
  const params = useLocalSearchParams<{ prayer?: string }>();
  const prayer = (PRAYERS as string[]).includes(params.prayer ?? "") ? (params.prayer as PrayerName) : "dhuhr";
  const [reciter, setReciter] = useState<ReciterId | null>(null);
  /** "waiting": the browser wants a tap before it plays anything. */
  const [sound, setSound] = useState<"off" | "playing" | "waiting">("off");
  const [busy, setBusy] = useState(false);
  const playing = sound === "playing";

  /** The person's own greeting, then the adhan if it is on for this prayer. */
  const play = useCallback(
    async (asked: boolean) => {
      const [settings, prefs] = await Promise.all([getPrayerSettings(), getNotificationPrefs()]);
      const r = reciterFor(prayer, settings);
      setReciter(r);
      const sounds: Sound[] = [];
      const hello = prefs.alertSound === "voice" ? await greetingFor(prayer).catch(() => null) : null;
      if (hello) sounds.push(hello);
      if (settings.adhan[prayer] || asked) sounds.push(fullAdhan(r));
      if (!sounds.length) return;
      setSound("playing");
      try {
        if (await speak(sounds)) setSound("off");
      } catch {
        setSound("waiting");
      }
    },
    [prayer]
  );

  useEffect(() => {
    play(false).catch(() => {});
    return stopAdhan;
  }, [play]);

  const toggle = () => {
    haptic("light");
    if (playing) {
      stopAdhan();
      setSound("off");
    } else play(true).catch(() => setSound("off"));
  };

  const prayed = async () => {
    setBusy(true);
    stopAdhan();
    try {
      await creditPrayer(prayer);
      haptic("success");
    } catch {}
    router.replace("/");
  };

  const name = RECITERS.find((r) => r.id === reciter)?.name ?? "";

  return (
    <View style={[s.wrap, { paddingTop: topPad }]}>
      <NightSky mode={prayer} />
      <Animated.View entering={FadeIn.duration(600)} style={s.center}>
        <Animated.View entering={ZoomIn.springify().damping(14)}>
          <Breathe amount={0.05} period={3600}>
            <NoorLantern state={{ glow: 1 }} size={170} rays />
          </Breathe>
        </Animated.View>
        <Animated.Text entering={FadeInDown.delay(200)} style={s.kicker}>
          IT'S TIME FOR
        </Animated.Text>
        <Animated.Text entering={FadeInDown.delay(300)} style={s.title}>
          {PRAYER_LABEL[prayer]}
        </Animated.Text>
        <Animated.Text entering={FadeInDown.delay(400)} style={s.ar}>
          {PRAYER_AR[prayer]}
        </Animated.Text>

        <Animated.View entering={FadeInDown.delay(500)}>
          <Pressable
            onPress={toggle}
            accessibilityRole="button"
            accessibilityLabel={playing ? "Stop the adhan" : "Play the adhan"}
            style={[s.player, sound === "waiting" && { borderColor: theme.colors.gold }]}
          >
            {playing ? (
              <Pulse from={0.5} period={1400}>
                <View style={s.dot} />
              </Pulse>
            ) : (
              <Icon name="bell" size={16} color={theme.colors.gold} strokeWidth={2} />
            )}
            <Text style={s.playerText}>{playing ? `Adhan · ${name}` : sound === "waiting" ? "Tap to hear the adhan" : "Play the adhan"}</Text>
            <Text style={s.playerAction}>{playing ? "Stop" : "▶"}</Text>
          </Pressable>
        </Animated.View>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(650)} style={s.actions}>
        <GradientButton label={busy ? "Saving…" : "I prayed"} onPress={prayed} disabled={busy} feedback="success" />
        <GlassButton
          label="Verify with Proof Mode"
          onPress={() => {
            stopAdhan();
            router.replace("/verify");
          }}
        />
        <Pressable
          onPress={() => {
            stopAdhan();
            leave();
          }}
          accessibilityRole="button"
          style={s.later}
        >
          <Text style={s.laterText}>Later</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg, paddingHorizontal: 24, paddingTop: 80, paddingBottom: 40 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 4 },
  kicker: { color: "rgba(245,247,255,0.7)", fontSize: 12, fontWeight: "800", letterSpacing: 2.4, marginTop: 8 },
  title: { fontFamily: fonts.display, fontSize: 56, lineHeight: 62, color: theme.colors.text },
  ar: { fontSize: 24, color: theme.colors.gold, lineHeight: 36 },
  player: {
    marginTop: 22,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
    borderColor: "rgba(244,205,126,0.35)",
  },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.colors.gold },
  playerText: { color: theme.colors.text, fontWeight: "700", fontSize: 14 },
  playerAction: { color: theme.colors.gold, fontWeight: "800", fontSize: 13 },
  actions: { gap: 10 },
  later: { alignItems: "center", padding: 10 },
  laterText: { color: "rgba(245,247,255,0.7)", fontWeight: "600" },
});
