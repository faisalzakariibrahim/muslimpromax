/**
 * Full-screen prayer moment, opened by tapping a prayer-time alert (or from
 * Today). Plays the full adhan for that prayer, then offers "I prayed" or
 * Proof Mode. iOS doesn't let apps take over the lock screen, so the alert
 * itself is a time-sensitive notification and this page is the full-screen part.
 */
import { useEffect, useState } from "react";
import { useTopPad } from "@/lib/insets";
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
import { playAdhan, reciterFor, RECITERS, stopAdhan } from "@/features/prayer/adhanAudio";
import { creditPrayer } from "@/features/notifications/useNotificationRouting";
import type { ReciterId } from "@/features/prayer/prayerSettings";

export default function PrayerTime() {
  const topPad = useTopPad(80);
  const params = useLocalSearchParams<{ prayer?: string }>();
  const prayer = (PRAYERS as string[]).includes(params.prayer ?? "") ? (params.prayer as PrayerName) : "dhuhr";
  const [reciter, setReciter] = useState<ReciterId | null>(null);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    getPrayerSettings().then((s) => {
      if (!alive) return;
      const r = reciterFor(prayer, s);
      setReciter(r);
      if (s.adhan[prayer]) {
        setPlaying(true);
        playAdhan(r, () => alive && setPlaying(false)).catch(() => setPlaying(false));
      }
    });
    return () => {
      alive = false;
      stopAdhan();
    };
  }, [prayer]);

  const toggle = () => {
    if (!reciter) return;
    haptic("light");
    if (playing) {
      stopAdhan();
      setPlaying(false);
    } else {
      setPlaying(true);
      playAdhan(reciter, () => setPlaying(false)).catch(() => setPlaying(false));
    }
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
            style={s.player}
          >
            {playing ? (
              <Pulse from={0.5} period={1400}>
                <View style={s.dot} />
              </Pulse>
            ) : (
              <Icon name="bell" size={16} color={theme.colors.gold} strokeWidth={2} />
            )}
            <Text style={s.playerText}>{playing ? `Adhan · ${name}` : "Play the adhan"}</Text>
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
            router.back();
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
