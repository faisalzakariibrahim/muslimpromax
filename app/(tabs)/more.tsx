import { notice } from "@/lib/notice";
import { useTopPad } from "@/lib/insets";
import { useCallback, useState } from "react";
import { View, Text, Platform, Pressable, StyleSheet, ScrollView } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { theme } from "@/lib/theme";
import { supabase } from "@/lib/supabase";
import { MARKS } from "@/lib/skin";
import { FEATURES } from "@/lib/features";
import { AccentText, Toggle, Eyebrow, Icon, fonts } from "@/lib/ui";
import { ScreenSky } from "@/lib/KaabaSky";
import { GlassCard, GlassButton } from "@/lib/glass";
import { ArtClock, ArtIcon } from "@/features/tools/ArtTile";
import type { ToolId } from "@/features/tools/art";
import { PlanCompare, EarlyAccessNote } from "@/features/plus/PlusBadge";
import { VoiceSettings } from "@/features/notifications/VoiceSettings";
import { Appear, PressableScale, haptic } from "@/lib/motion";
import { signOut } from "@/features/auth/account";
import { ConfirmSheet } from "@/lib/ConfirmSheet";
import { startPeriodPause, endPeriodPause } from "@/features/prayer/prayerLog";
import { getNotificationPrefs, setNotificationPrefs } from "@/features/notifications/prefs";
import { schedulePrayerNotifications, syncPause } from "@/features/notifications/prayerNotifications";
import { allowExactAlarms, exactAlarmsAllowed } from "@/features/notifications/exactAlarms";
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
  const [leaving, setLeaving] = useState(false);
  const [exact, setExact] = useState(true);

  useFocusEffect(
    useCallback(() => {
      supabase.auth.getUser().then(async ({ data }) => {
        if (!data.user) return;
        const { data: p } = await supabase.from("profiles").select("*").eq("id", data.user.id).single();
        setName(p?.display_name ?? "");
        setStreak(p?.current_streak ?? 0);
        if (p?.mark_color) setMark(p.mark_color);
      });
      syncPause().then(setPaused).catch(() => {});
      getNotificationPrefs().then((p) => {
        setNotify(p.enabled);
        setReminder(p.reminderMinutes);
      });
      getAppPrefs().then((p) => setRamadan(p.ramadan));
      exactAlarmsAllowed().then(setExact);
    }, [])
  );

  const toggleNotify = async () => {
    haptic("light");
    const next = !notify;
    setNotify(next);
    await setNotificationPrefs({ enabled: next });
    schedulePrayerNotifications().catch(() => {});
  };
  // Android: alerts set before this was allowed are inexact, so set them again.
  const allowExact = async () => {
    haptic("light");
    const ok = await allowExactAlarms();
    setExact(ok);
    if (ok) schedulePrayerNotifications().catch(() => {});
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
      setPaused(await syncPause());
    } catch (e: any) {
      notice("Couldn't update Period Pause", e.message);
    }
  };
  const toggleRamadan = async () => {
    haptic("light");
    const next = !ramadan;
    setRamadan(next);
    await setAppPrefs({ ramadan: next });
  };
  const initial = (name.trim() || "Y")[0].toUpperCase();

  return (
    <View style={s.wrap}>
      <ScreenSky />
      <ArtClock>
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
              {FEATURES.plus && <Text style={s.plan}>{plus.isPlus ? "Plus member" : "Free plan"}</Text>}
            </View>
            <View style={s.streak}>
              <Icon name="flame" size={16} color={theme.colors.gold} strokeWidth={2} />
              <Text style={s.streakNum}>{streak}</Text>
            </View>
          </GlassCard>
        </Appear>

        {FEATURES.plus && purchasesEnabled && !plus.isPlus && (
          <Appear i={1}>
            <PressableScale
              onPress={() => router.push({ pathname: "/paywall", params: { reason: "Guard every salah, together." } })}
              accessibilityRole="button"
              accessibilityLabel="Try Plus free for 7 days"
            >
              <GlassCard style={s.upsell} radius={24} tint="rgba(244,205,126,0.14)">
                <ArtIcon id="premium" size={48} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.upsellTitle}>Try Plus free for 7 days</Text>
                  <Text style={s.upsellSub}>Proof Mode, Brick Mode, unlimited circles</Text>
                </View>
                <Icon name="chevron" size={16} color={theme.colors.gold} strokeWidth={2.2} />
              </GlassCard>
            </PressableScale>
          </Appear>
        )}

        {FEATURES.plus && (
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
        )}

        <Appear i={3}>
          <Eyebrow style={{ marginTop: 6, marginBottom: 8 }}>Reminders</Eyebrow>
          <GlassCard padded={false}>
            <Row art="salat" title="Prayer times & adhan" sub="Method, Asr time, adjustments, reciters" onPress={() => router.push("/prayer-settings")}>
              <Icon name="chevron" size={14} color="rgba(245,247,255,0.5)" strokeWidth={2} />
            </Row>
            <Row art="bell" title="Prayer reminders" sub={Platform.OS === "web" ? "Your greeting and the adhan when each prayer begins" : "Alerts with “I prayed” and “Verify now”"}>
              <Toggle value={notify} onPress={toggleNotify} accessibilityLabel="Prayer reminders" />
            </Row>
            <Row art="hourglass" title="Heads-up before prayer" sub="A quiet alert before each salah" onPress={notify ? cycleReminder : undefined} dim={!notify} last={!notify || exact}>
              <View style={s.valuePill}>
                <AccentText style={s.value}>{reminder ? `${reminder} min` : "Off"}</AccentText>
              </View>
            </Row>
            {notify && !exact && (
              <Row art="bell" title="Alert on the exact minute" sub="Android may hold prayer alerts back to save battery. Allow Alarms & reminders." onPress={allowExact} last>
                <View style={s.valuePill}>
                  <AccentText style={s.value}>Allow</AccentText>
                </View>
              </Row>
            )}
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
            <Row art="evening" title="Period Pause" sub="Hold your streak and silence reminders. No guilt.">
              <Toggle value={paused} onPress={togglePause} activeColor={theme.colors.gold} accessibilityLabel="Period Pause" />
            </Row>
            <Row art="fasting" title="Ramadan mode" sub="Iftar and suhoor countdowns on Today" last>
              <Toggle value={ramadan} onPress={toggleRamadan} accessibilityLabel="Ramadan mode" />
            </Row>
          </GlassCard>
        </Appear>

        <Appear i={4}>
          <Eyebrow style={{ marginTop: 6, marginBottom: 8 }}>About & account</Eyebrow>
          <GlassCard padded={false}>
            {(
              [
                ["Privacy policy", "/privacy"],
                ["Terms of use", "/terms"],
                ["Credits & licenses", "/credits"],
              ] as const
            ).map(([label, href]) => (
              <Pressable key={href} style={[s.link, s.rowBorder]} onPress={() => router.push(href)} accessibilityRole="link">
                <Text style={s.linkText}>{label}</Text>
                <Icon name="chevron" size={14} color="rgba(245,247,255,0.5)" strokeWidth={2} />
              </Pressable>
            ))}
            <Pressable style={[s.link, s.rowBorder]} onPress={() => setLeaving(true)} accessibilityRole="button">
              <Text style={s.linkText}>Sign out</Text>
            </Pressable>
            <Pressable style={s.link} onPress={() => router.push("/delete-account")} accessibilityRole="button">
              <Text style={[s.linkText, { color: theme.colors.danger }]}>Delete my account</Text>
            </Pressable>
          </GlassCard>
        </Appear>
      </ScrollView>
      </ArtClock>
      <ConfirmSheet
        visible={leaving}
        title="Sign out?"
        body="Your prayers and circles stay saved to your account. Prayer alerts stop on this phone until you sign in again."
        action="Sign out"
        busyLabel="Signing out…"
        onConfirm={signOut}
        onClose={() => setLeaving(false)}
      />
    </View>
  );
}

function Row({
  art,
  title,
  sub,
  children,
  onPress,
  dim,
  last,
}: {
  art: ToolId;
  title: string;
  sub: string;
  children: React.ReactNode;
  onPress?: () => void;
  dim?: boolean;
  last?: boolean;
}) {
  const style = [s.row, !last && s.rowBorder, dim && { opacity: 0.5 }];
  const inside = (
    <>
      <ArtIcon id={art} size={42} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.rowTitle}>{title}</Text>
        <Text style={s.rowSub}>{sub}</Text>
      </View>
      {children}
    </>
  );
  // A row that only holds a switch isn't a button; a disabled one would make the switch read as disabled too.
  if (!onPress) return <View style={style}>{inside}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={style}>
      {inside}
    </Pressable>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  content: { ...theme.column, paddingHorizontal: 18, paddingTop: 64, paddingBottom: 130, gap: 12 },
  profile: { flexDirection: "row", alignItems: "center", gap: 14, padding: 18 },
  avatarRing: { width: 60, height: 60, borderRadius: 30, borderWidth: 1.5, padding: 3 },
  avatar: { flex: 1, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  avatarText: { color: theme.colors.bg, fontWeight: "800", fontSize: 22 },
  name: { fontFamily: fonts.display, fontSize: 24, lineHeight: 30, color: theme.colors.text },
  plan: { fontSize: 13, color: theme.colors.gold },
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
    borderColor: "rgba(244,205,126,0.4)",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  upsellTitle: { fontWeight: "800", color: theme.colors.gold, fontSize: 15 },
  upsellSub: { fontSize: 13, color: "rgba(245,247,255,0.75)" },

  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 15, paddingHorizontal: 16 },
  rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "rgba(255,255,255,0.1)" },
  rowTitle: { fontWeight: "600", color: theme.colors.text, fontSize: 15.5 },
  rowSub: { fontSize: 12.5, lineHeight: 17, color: "rgba(245,247,255,0.6)" },
  valuePill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: theme.colors.surface2 },
  value: { fontWeight: "700" },

  link: { flexDirection: "row", alignItems: "center", paddingVertical: 15, paddingHorizontal: 16 },
  linkText: { flex: 1, color: theme.colors.text, fontWeight: "600", fontSize: 15.5 },
});
