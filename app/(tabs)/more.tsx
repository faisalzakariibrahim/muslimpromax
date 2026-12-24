import { useCallback, useState } from "react";
import { useTopPad } from "@/lib/insets";
import { View, Text, Pressable, StyleSheet, ScrollView, Alert } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { theme } from "@/lib/theme";
import { supabase } from "@/lib/supabase";
import { MARKS } from "@/lib/skin";
import { Toggle, Eyebrow, Icon, fonts } from "@/lib/ui";
import { NightSky } from "@/lib/NightSky";
import { GlassCard, GlassButton } from "@/lib/glass";
import { PlanCompare, EarlyAccessNote } from "@/features/plus/PlusBadge";
import { VoiceSettings } from "@/features/notifications/VoiceSettings";
import { Appear, PressableScale, haptic } from "@/lib/motion";
import { signOut } from "@/features/auth/useSession";
import { startPeriodPause, endPeriodPause } from "@/features/prayer/prayerLog";
import { getNotificationPrefs, setNotificationPrefs } from "@/features/notifications/prefs";
import { schedulePrayerNotifications } from "@/features/notifications/prayerNotifications";
import { getAppPrefs, setAppPrefs } from "@/features/settings/appPrefs";
import { usePlus, purchasesEnabled } from "@/features/plus/plus";

const REMINDER_OPTIONS = [0, 5, 10, 15];

export default function More() {
  const topPad = useTopPad(64);
  const plus = usePlus();
  const [name, setName] = useState("");
  const [mark, setMark] = useState(MARKS[0]);
  const [streak, setStreak] = useState(0);
  const [paused, setPaused] = useState(false);
  const [notify, setNotify] = useState(true);
  const [reminder, setReminder] = useState(10);
  const [ramadan, setRamadan] = useState(false);

  useFocusEffect(
    useCallback(() => {
      supabase.auth.getUser().then(async ({ data }) => {
        if (!data.user) return;
        const { data: p } = await supabase.from("profiles").select("*").eq("id", data.user.id).single();
        setName(p?.display_name ?? "");
        setPaused(!!p?.period_pause);
        setStreak(p?.current_streak ?? 0);
        if (p?.mark_color) setMark(p.mark_color);
      });
      getNotificationPrefs().then((p) => {
        setNotify(p.enabled);
        setReminder(p.reminderMinutes);
      });
      getAppPrefs().then((p) => setRamadan(p.ramadan));
    }, [])
  );

  const toggleNotify = async () => {
    haptic("light");
    const next = !notify;
    setNotify(next);
    await setNotificationPrefs({ enabled: next });
    schedulePrayerNotifications().catch(() => {});
  };
  const cycleReminder = async () => {
    haptic("selection");
    const next = REMINDER_OPTIONS[(REMINDER_OPTIONS.indexOf(reminder) + 1) % REMINDER_OPTIONS.length];
    setReminder(next);
    await setNotificationPrefs({ reminderMinutes: next });
    schedulePrayerNotifications().catch(() => {});
  };
  const togglePause = async () => {
    haptic("light");
    try {
      paused ? await endPeriodPause() : await startPeriodPause();
      setPaused(!paused);
    } catch (e: any) {
      Alert.alert("Couldn't update Period Pause", e.message);
    }
  };
  const toggleRamadan = async () => {
    haptic("light");
    const next = !ramadan;
    setRamadan(next);
    await setAppPrefs({ ramadan: next });
  };
  const confirmSignOut = () =>
    Alert.alert("Sign out?", "Your prayers and circles stay saved to your account.", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => signOut() },
    ]);

  const initial = (name.trim() || "Y")[0].toUpperCase();

  return (
    <View style={s.wrap}>
      <NightSky mode="night" />
      <ScrollView contentContainerStyle={[s.content, { paddingTop: topPad }]} showsVerticalScrollIndicator={false}>
        <Appear i={0}>
          <GlassCard style={s.profile} radius={28}>
            <View style={[s.avatarRing, { borderColor: mark }]}>
              <View style={[s.avatar, { backgroundColor: mark }]}>
                <Text style={s.avatarText}>{initial}</Text>
              </View>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.name} numberOfLines={1}>
                {name || "Your profile"}
              </Text>
              <Text style={s.plan}>{plus.isPlus ? "Plus member" : "Free plan"}</Text>
            </View>
            <View style={s.streak}>
              <Icon name="flame" size={16} color={theme.colors.gold} strokeWidth={2} />
              <Text style={s.streakNum}>{streak}</Text>
            </View>
          </GlassCard>
        </Appear>

        {purchasesEnabled && !plus.isPlus && (
          <Appear i={1}>
            <PressableScale
              onPress={() => router.push({ pathname: "/paywall", params: { reason: "Guard every salah, together." } })}
              accessibilityRole="button"
              accessibilityLabel="Try Plus free for 7 days"
            >
              <View style={s.upsell}>
                <LinearGradient colors={["#3A2C5E", "#4A3A3A", "#5C4426"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
                <View style={s.upsellIcon}>
                  <Icon name="sparkle" size={22} color={theme.colors.gold} strokeWidth={1.8} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.upsellTitle}>Try Plus free for 7 days</Text>
                  <Text style={s.upsellSub}>Proof Mode, Brick Mode, unlimited circles</Text>
                </View>
                <Icon name="chevron" size={16} color={theme.colors.gold} strokeWidth={2.2} />
              </View>
            </PressableScale>
          </Appear>
        )}

        <Appear i={2}>
          <Eyebrow style={{ marginTop: 6, marginBottom: 8 }}>Your plan</Eyebrow>
          <GlassCard style={{ gap: 12 }}>
            <Text style={s.planTitle}>{plus.isPlus ? "MuslimProMax Plus" : "Free plan"}</Text>
            <EarlyAccessNote style={{ alignSelf: "flex-start" }} />
            <PlanCompare />
            {!plus.isPlus && (
              <GlassButton
                label="See MuslimProMax Plus"
                onPress={() => router.push({ pathname: "/paywall", params: { reason: "Guard every salah, together." } })}
                textStyle={{ color: theme.colors.gold }}
              />
            )}
          </GlassCard>
        </Appear>

        <Appear i={3}>
          <Eyebrow style={{ marginTop: 6, marginBottom: 8 }}>Reminders</Eyebrow>
          <GlassCard padded={false}>
            <Row title="Prayer times & adhan" sub="Method, Asr time, adjustments, reciters" onPress={() => router.push("/prayer-settings")}>
              <Icon name="chevron" size={14} color="rgba(245,247,255,0.5)" strokeWidth={2} />
            </Row>
            <Row title="Prayer reminders" sub="Alerts with “I prayed” and “Verify now”">
              <Toggle value={notify} onPress={toggleNotify} accessibilityLabel="Prayer reminders" />
            </Row>
            <Row title="Heads-up before prayer" sub="A quiet alert before each salah" onPress={notify ? cycleReminder : undefined} dim={!notify} last>
              <View style={s.valuePill}>
                <Text style={s.value}>{reminder ? `${reminder} min` : "Off"}</Text>
              </View>
            </Row>
          </GlassCard>
          {notify && (
            <>
              <Eyebrow style={{ marginTop: 14, marginBottom: 8 }}>Prayer alert sound</Eyebrow>
              <GlassCard>
                <VoiceSettings />
              </GlassCard>
            </>
          )}
        </Appear>

        <Appear i={3}>
          <Eyebrow style={{ marginTop: 6, marginBottom: 8 }}>Modes</Eyebrow>
          <GlassCard padded={false}>
            <Row title="Period Pause" sub="Hold your streak and silence reminders. No guilt.">
              <Toggle value={paused} onPress={togglePause} activeColor={theme.colors.gold} accessibilityLabel="Period Pause" />
            </Row>
            <Row title="Ramadan mode" sub="Iftar and suhoor countdowns on Today" last>
              <Toggle value={ramadan} onPress={toggleRamadan} accessibilityLabel="Ramadan mode" />
            </Row>
          </GlassCard>
        </Appear>

        <Appear i={4}>
          <Pressable style={s.signout} onPress={() => router.push("/credits")} accessibilityRole="link">
            <Text style={[s.signoutText, { color: "rgba(245,247,255,0.6)" }]}>Credits & licenses</Text>
          </Pressable>
          <Pressable style={s.signout} onPress={confirmSignOut} accessibilityRole="button">
            <Text style={s.signoutText}>Sign out</Text>
          </Pressable>
        </Appear>
      </ScrollView>
    </View>
  );
}

function Row({
  title,
  sub,
  children,
  onPress,
  dim,
  last,
}: {
  title: string;
  sub: string;
  children: React.ReactNode;
  onPress?: () => void;
  dim?: boolean;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      style={[s.row, !last && s.rowBorder, dim && { opacity: 0.5 }]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.rowTitle}>{title}</Text>
        <Text style={s.rowSub}>{sub}</Text>
      </View>
      {children}
    </Pressable>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  content: { paddingHorizontal: 18, paddingTop: 64, paddingBottom: 130, gap: 12 },
  profile: { flexDirection: "row", alignItems: "center", gap: 14, padding: 18 },
  avatarRing: { width: 60, height: 60, borderRadius: 30, borderWidth: 1.5, padding: 3 },
  avatar: { flex: 1, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  avatarText: { color: theme.colors.bg, fontWeight: "800", fontSize: 22 },
  name: { fontFamily: fonts.display, fontSize: 24, lineHeight: 30, color: theme.colors.text },
  plan: { fontSize: 13, color: "rgba(245,247,255,0.6)" },
  planTitle: { fontFamily: fonts.display, fontSize: 20, color: theme.colors.text },
  streak: {
    alignItems: "center",
    gap: 2,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: "rgba(244,205,126,0.1)",
    borderWidth: 1,
    borderColor: "rgba(244,205,126,0.3)",
  },
  streakNum: { color: theme.colors.gold, fontWeight: "800", fontSize: 16, fontVariant: ["tabular-nums"] },

  upsell: {
    overflow: "hidden",
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(244,205,126,0.4)",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  upsellIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(244,205,126,0.14)",
  },
  upsellTitle: { fontWeight: "800", color: theme.colors.gold, fontSize: 15 },
  upsellSub: { fontSize: 13, color: "rgba(245,247,255,0.75)" },

  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 15, paddingHorizontal: 16 },
  rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "rgba(255,255,255,0.1)" },
  rowTitle: { fontWeight: "600", color: theme.colors.text, fontSize: 15.5 },
  rowSub: { fontSize: 12.5, lineHeight: 17, color: "rgba(245,247,255,0.6)" },
  valuePill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: "rgba(61,220,151,0.12)" },
  value: { color: theme.colors.primary, fontWeight: "700" },

  signout: { alignItems: "center", padding: 16 },
  signoutText: { color: theme.colors.danger, fontWeight: "600", fontSize: 15 },
});
