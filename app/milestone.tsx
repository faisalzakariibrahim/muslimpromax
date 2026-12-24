import { useEffect, useState } from "react";
import { useTopPad } from "@/lib/insets";
import { View, Text, Pressable, StyleSheet, Alert } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import Svg, { Defs, LinearGradient, RadialGradient, Stop, Rect, Circle } from "react-native-svg";
import { theme } from "@/lib/theme";
import { TilePattern, fonts, useSvgId } from "@/lib/ui";
import { badgeFor, markBadgeSeen, BADGES } from "@/features/prayer/milestones";
import { myCircles, postToFeed } from "@/features/circle/circle";
import { supabase } from "@/lib/supabase";

export default function Milestone() {
  const topPad = useTopPad(90);
  const { days } = useLocalSearchParams<{ days: string }>();
  const badge = badgeFor(Number(days)) ?? BADGES[0];
  const [posting, setPosting] = useState(false);
  const auraId = useSvgId("badge-aura-");
  const goldId = useSvgId("badge-gold-");

  // Seen as soon as it's shown, so it never pops up twice.
  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) markBadgeSeen(data.user.id, badge.days).catch(() => {});
    });
  }, [badge.days]);

  const close = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)"));

  const post = async () => {
    setPosting(true);
    try {
      const circles = await myCircles();
      if (!circles.length) {
        Alert.alert("No circle yet", "Start or join a Prayer Circle to share your milestones.");
        return;
      }
      await Promise.all(circles.map((c) => postToFeed(c.id, "streak_milestone", { days: badge.days })));
      router.replace("/circle");
    } catch (e: any) {
      Alert.alert("Couldn't post", e.message);
    } finally {
      setPosting(false);
    }
  };

  return (
    <View style={s.wrap}>
      <TilePattern opacity={0.08} />
      <View style={[s.top, { paddingTop: topPad }]}>
        <Text style={s.eyebrow}>Badge unlocked</Text>

        <View style={s.badge} accessibilityRole="image" accessibilityLabel={`${badge.title} badge, ${badge.days} days`}>
          <Svg width={260} height={260} viewBox="0 0 260 260" style={StyleSheet.absoluteFill}>
            <Defs>
              <RadialGradient id={auraId} cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={theme.colors.gold} stopOpacity={0.35} />
                <Stop offset="0.65" stopColor={theme.colors.gold} stopOpacity={0} />
              </RadialGradient>
              <LinearGradient id={goldId} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor="#F3DCA6" />
                <Stop offset="1" stopColor="#B98D45" />
              </LinearGradient>
            </Defs>
            <Circle cx={130} cy={130} r={130} fill={`url(#${auraId})`} />
            <Rect x={52} y={52} width={156} height={156} rx={18} fill={`url(#${goldId})`} />
            <Rect x={52} y={52} width={156} height={156} rx={18} fill={`url(#${goldId})`} transform="rotate(45 130 130)" />
            <Circle cx={130} cy={130} r={65} fill={theme.colors.surface} stroke="rgba(244,205,126,0.6)" strokeWidth={2} />
          </Svg>
          <Text style={s.days}>{badge.days}</Text>
          <Text style={s.daysLabel}>days</Text>
        </View>

        <Text style={s.ar}>{badge.ar}</Text>
        <Text style={s.title}>{badge.title}</Text>
        <Text style={s.line}>{badge.line}</Text>
      </View>

      <View style={s.actions}>
        <Pressable style={[s.btn, s.closeBtn]} onPress={close} accessibilityRole="button">
          <Text style={s.closeText}>Close</Text>
        </Pressable>
        <Pressable
          style={[s.btn, s.postBtn, posting && { opacity: 0.6 }]}
          onPress={post}
          disabled={posting}
          accessibilityRole="button"
        >
          <Text style={s.postText}>{posting ? "Posting…" : "Post to Circle"}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  top: { flex: 1, alignItems: "center", paddingTop: 90, paddingHorizontal: 28, gap: 6 },
  eyebrow: { fontSize: 12, textTransform: "uppercase", letterSpacing: 2, color: theme.colors.gold },
  badge: { width: 260, height: 260, alignItems: "center", justifyContent: "center", marginVertical: 4 },
  days: { fontFamily: fonts.display, fontSize: 56, lineHeight: 60, color: theme.colors.gold },
  daysLabel: { fontSize: 11, letterSpacing: 2, textTransform: "uppercase", color: "rgba(245,247,255,0.75)" },
  ar: { fontSize: 36, color: theme.colors.gold, lineHeight: 48 },
  title: { fontFamily: fonts.display, fontSize: 34, color: theme.colors.text },
  line: { fontSize: 15, lineHeight: 21, color: "rgba(245,247,255,0.78)", textAlign: "center", maxWidth: 290 },
  actions: { flexDirection: "row", gap: 10, paddingHorizontal: 20, paddingBottom: 40 },
  btn: { flex: 1, borderRadius: 999, padding: 16, alignItems: "center" },
  closeBtn: { backgroundColor: theme.colors.surface2 },
  closeText: { color: theme.colors.text, fontWeight: "700" },
  postBtn: { backgroundColor: theme.colors.gold },
  postText: { color: theme.colors.bg, fontWeight: "700" },
});
