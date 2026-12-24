import { useEffect, useState } from "react";
import { useTopPad } from "@/lib/insets";
import { View, Text, Pressable, StyleSheet, ScrollView } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import { theme } from "@/lib/theme";
import { PRAYERS, PrayerName } from "@/lib/prayerTimes";
import { PRAYER_AR, PRAYER_LABEL } from "@/lib/skin";
import { SkyGradient, TilePattern, Toggle, fonts } from "@/lib/ui";
import { NoorLantern } from "@/features/companion/NoorLantern";
import { sharePrayer, PrayerStatus } from "@/features/prayer/prayerLog";
import { newBadge, seenBadges } from "@/features/prayer/milestones";
import { myCircles } from "@/features/circle/circle";
import { supabase } from "@/lib/supabase";

/**
 * Shown right after a prayer is logged (Today, Proof Mode).
 *
 * Params: prayer, status (on_time|late), verified (1|0), gain (Noor delta),
 * streak (after logging), done (comma list of prayers logged today), reason
 * (optional Proof Mode message).
 *
 * Logging callers pass share:false to logPrayer; this screen posts to the
 * circle on "Alhamdulillah" if the Share toggle is on.
 */
const SKY = [
  { offset: 0, color: "#1A1F4E" },
  { offset: 0.45, color: theme.colors.surface },
  { offset: 0.8, color: theme.colors.bg },
  { offset: 1, color: theme.colors.bg },
];

export default function Celebrate() {
  const topPad = useTopPad(80);
  const p = useLocalSearchParams<{
    prayer: string;
    status: string;
    verified?: string;
    gain?: string;
    streak?: string;
    done?: string;
    reason?: string;
  }>();
  const prayer = (PRAYERS.includes(p.prayer as PrayerName) ? p.prayer : "fajr") as PrayerName;
  const status: PrayerStatus = p.status === "late" ? "late" : "on_time";
  const verified = p.verified === "1";
  const gain = Number(p.gain ?? 0) || 0;
  const streak = Number(p.streak ?? 0) || 0;
  const done = new Set((p.done ?? "").split(",").filter(Boolean));
  done.add(prayer);

  const [share, setShare] = useState(true);
  const [circleName, setCircleName] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    myCircles()
      .then((cs) => setCircleName(cs.length === 1 ? cs[0].name : cs.length ? `${cs.length} circles` : null))
      .catch(() => {});
  }, []);

  /** Share (if chosen), then show a newly earned badge or return. */
  const finish = async (then?: () => void) => {
    if (leaving) return;
    setLeaving(true);
    if (share && circleName) await sharePrayer(prayer, status, verified).catch(() => {});

    const { data } = await supabase.auth.getUser();
    const uid = data.user?.id;
    const badge = uid ? newBadge(streak, await seenBadges(uid)) : null;
    if (badge) return router.replace({ pathname: "/milestone", params: { days: String(badge.days) } });

    if (then) then();
    else router.back();
  };

  const title = `${PRAYER_LABEL[prayer]}, ${verified ? "verified" : status === "on_time" ? "on time" : "logged"}`;
  const sub = verified
    ? p.reason || "MashaAllah. Proof Mode confirmed your prayer spot."
    : status === "late"
      ? "Late is still light. May Allah accept it."
      : "Your light grew brighter. May Allah accept it.";

  return (
    <View style={s.wrap}>
      <SkyGradient stops={SKY} style={StyleSheet.absoluteFill} />
      <TilePattern opacity={0.08} />

      <ScrollView contentContainerStyle={[s.top, { paddingTop: topPad }]} bounces={false}>
        <NoorLantern state={{ glow: 1 }} size={190} rays />
        <Text style={s.ar}>{PRAYER_AR[prayer]}</Text>
        <Text style={s.title}>{title}</Text>
        <Text style={s.sub}>{sub}</Text>

        <View style={s.pills}>
          <View style={[s.pill, s.goldPill]}>
            <Text style={[s.pillText, { color: theme.colors.gold }]}>
              {gain > 0 ? `+${gain} Noor` : "Noor at full light"}
            </Text>
          </View>
          {verified && (
            <View style={[s.pill, s.greenPill]}>
              <Text style={[s.pillText, { color: theme.colors.primary, fontWeight: "700" }]}>Apps unlocked</Text>
            </View>
          )}
        </View>

        <View style={s.dots} accessibilityLabel={`${done.size} of 5 prayers logged today`}>
          {PRAYERS.map((name) => {
            const isThis = name === prayer;
            const isDone = done.has(name);
            return (
              <View key={name} style={s.dotCol}>
                <View
                  style={[
                    s.dot,
                    {
                      backgroundColor: isThis ? theme.colors.gold : isDone ? theme.colors.primary : "transparent",
                      borderColor: isThis || isDone ? "transparent" : "rgba(245,247,255,0.25)",
                    },
                    isThis && s.dotGlow,
                  ]}
                />
                <Text style={s.dotLabel}>{PRAYER_LABEL[name]}</Text>
              </View>
            );
          })}
        </View>
      </ScrollView>

      <View style={s.bottom}>
        {circleName && (
          <View style={s.shareRow}>
            <Text style={s.shareText}>
              Share with <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{circleName}</Text>
            </Text>
            <Toggle value={share} onPress={() => setShare((v) => !v)} accessibilityLabel="Share with your circle" />
          </View>
        )}
        <Pressable
          style={({ pressed }) => [s.primary, pressed && s.pressed]}
          onPress={() => finish()}
          disabled={leaving}
          accessibilityRole="button"
        >
          <Text style={s.primaryText}>Alhamdulillah</Text>
        </Pressable>
        <Pressable
          style={s.goldBtn}
          onPress={() => finish(() => router.replace("/tasbih"))}
          disabled={leaving}
          accessibilityRole="button"
        >
          <Text style={s.goldText}>Tasbih after salah · 33 · 33 · 34</Text>
        </Pressable>
        {!verified && (
          <Pressable
            style={s.link}
            onPress={() => finish(() => router.replace("/verify"))}
            disabled={leaving}
            accessibilityRole="button"
          >
            <Text style={s.linkText}>
              Verify with <Text style={{ color: theme.colors.gold, fontWeight: "700" }}>Proof Mode</Text>
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  top: { flexGrow: 1, alignItems: "center", paddingTop: 80, paddingHorizontal: 28, gap: 6 },
  ar: { fontSize: 32, color: theme.colors.gold, marginTop: 10, lineHeight: 44 },
  title: { fontFamily: fonts.display, fontSize: 36, lineHeight: 40, color: theme.colors.text, textAlign: "center" },
  sub: { fontSize: 15, color: "rgba(245,247,255,0.78)", textAlign: "center", maxWidth: 280 },
  pills: { flexDirection: "row", gap: 8, marginTop: 14 },
  pill: { borderWidth: 1, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14 },
  goldPill: { backgroundColor: "rgba(244,205,126,0.16)", borderColor: "rgba(244,205,126,0.4)" },
  greenPill: { backgroundColor: "rgba(61,220,151,0.14)", borderColor: "rgba(61,220,151,0.4)" },
  pillText: { fontSize: 15, fontWeight: "800" },
  dots: { flexDirection: "row", gap: 14, marginTop: 22 },
  dotCol: { alignItems: "center", gap: 6 },
  dot: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5 },
  dotGlow: {
    shadowColor: theme.colors.gold,
    shadowOpacity: 0.8,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  dotLabel: { fontSize: 11, color: "rgba(245,247,255,0.7)" },

  bottom: { paddingHorizontal: 20, paddingBottom: 40, gap: 10 },
  shareRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(16,23,58,0.75)",
    borderWidth: 1,
    borderColor: "rgba(245,247,255,0.1)",
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  shareText: { flex: 1, fontSize: 14, color: "rgba(245,247,255,0.88)" },
  primary: { backgroundColor: theme.colors.primary, borderRadius: 999, padding: 17, alignItems: "center" },
  primaryText: { color: theme.colors.bg, fontWeight: "700", fontSize: 17 },
  pressed: { transform: [{ scale: 0.98 }] },
  goldBtn: {
    backgroundColor: "rgba(244,205,126,0.1)",
    borderWidth: 1,
    borderColor: "rgba(244,205,126,0.35)",
    borderRadius: 999,
    padding: 14,
    alignItems: "center",
  },
  goldText: { color: theme.colors.gold, fontWeight: "700", fontSize: 15 },
  link: { padding: 4, alignItems: "center" },
  linkText: { fontSize: 14, color: "rgba(245,247,255,0.75)" },
});
