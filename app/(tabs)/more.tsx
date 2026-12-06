import { useCallback, useState } from "react";
import { View, Text, Pressable, StyleSheet, ScrollView, Alert } from "react-native";
import { router, useFocusEffect } from "expo-router";
import * as Location from "expo-location";
import { theme } from "@/lib/theme";
import { supabase } from "@/lib/supabase";
import { MARKS } from "@/lib/skin";
import { TilePattern, Toggle, Eyebrow, fonts } from "@/lib/ui";
import { qiblaDirection } from "@/lib/prayerTimes";
import { signOut } from "@/features/auth/useSession";
import { startPeriodPause, endPeriodPause } from "@/features/prayer/prayerLog";
import { getNotificationPrefs, setNotificationPrefs } from "@/features/notifications/prefs";
import { schedulePrayerNotifications } from "@/features/notifications/prayerNotifications";
import { getAppPrefs, setAppPrefs } from "@/features/settings/appPrefs";
import { cardinal, norm } from "@/features/qibla/qibla";
import { usePlus, purchasesEnabled } from "@/features/plus/plus";

const REMINDER_OPTIONS = [0, 5, 10, 15];

type Tile = { ar: string; label: string; sub: string; href: string; wide?: boolean };

export default function More() {
  const plus = usePlus();
  const [name, setName] = useState("");
  const [mark, setMark] = useState(MARKS[0]);
  const [streak, setStreak] = useState(0);
  const [paused, setPaused] = useState(false);
  const [notify, setNotify] = useState(true);
  const [reminder, setReminder] = useState(10);
  const [ramadan, setRamadan] = useState(false);
  const [qibla, setQibla] = useState<string | null>(null);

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
      // Qibla teaser only if location is already allowed (no prompt from here).
      Location.getForegroundPermissionsAsync()
        .then(async ({ granted }) => {
          if (!granted) return;
          const pos = await Location.getLastKnownPositionAsync();
          if (!pos) return;
          const b = Math.round(norm(qiblaDirection(pos.coords.latitude, pos.coords.longitude)));
          setQibla(`${b}° ${cardinal(b)} from here`);
        })
        .catch(() => {});
    }, [])
  );

  const toggleNotify = async () => {
    const next = !notify;
    setNotify(next);
    await setNotificationPrefs({ enabled: next });
    schedulePrayerNotifications().catch(() => {});
  };
  const cycleReminder = async () => {
    const next = REMINDER_OPTIONS[(REMINDER_OPTIONS.indexOf(reminder) + 1) % REMINDER_OPTIONS.length];
    setReminder(next);
    await setNotificationPrefs({ reminderMinutes: next });
    schedulePrayerNotifications().catch(() => {});
  };
  const togglePause = async () => {
    try {
      paused ? await endPeriodPause() : await startPeriodPause();
      setPaused(!paused);
    } catch (e: any) {
      Alert.alert("Couldn't update Period Pause", e.message);
    }
  };
  const toggleRamadan = async () => {
    const next = !ramadan;
    setRamadan(next);
    await setAppPrefs({ ramadan: next });
  };
  const confirmSignOut = () =>
    Alert.alert("Sign out?", "Your prayers and circles stay saved to your account.", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => signOut() },
    ]);

  const library: Tile[] = [
    { ar: "القرآن", label: "Qur'an", sub: "114 surahs · offline", href: "/quran" },
    { ar: "دعاء", label: "Dua & Adhkar", sub: "Hisnul Muslim", href: "/dua" },
    { ar: "تسبيح", label: "Tasbih", sub: "Dhikr counter", href: "/tasbih" },
    { ar: "القبلة", label: "Qibla", sub: qibla ?? "Compass to Makkah", href: "/qibla" },
    { ar: "حديث", label: "Hadith", sub: "Coming soon", href: "/hadith", wide: true },
  ];

  const initial = (name.trim() || "Y")[0].toUpperCase();
  const planText = plus.isPlus ? "Plus member" : `Free plan · ${streak}-day streak`;

  return (
    <ScrollView style={s.wrap} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <View style={s.profile}>
        <View style={[s.avatar, { backgroundColor: mark }]}>
          <Text style={s.avatarText}>{initial}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.name}>{name || "Your profile"}</Text>
          <Text style={s.plan}>{planText}</Text>
        </View>
      </View>

      {purchasesEnabled && !plus.isPlus && (
        <Pressable
          style={s.upsell}
          onPress={() => router.push({ pathname: "/paywall", params: { reason: "Guard every salah, together." } })}
          accessibilityRole="button"
        >
          <TilePattern opacity={0.16} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.upsellTitle}>Try Plus free for 7 days</Text>
            <Text style={s.upsellSub}>Proof Mode, Brick Mode, unlimited circles</Text>
          </View>
          <Text style={s.chev}>›</Text>
        </Pressable>
      )}

      <Eyebrow style={{ marginTop: 6 }}>Library · free forever</Eyebrow>
      <View style={s.grid}>
        {library.map((t) => (
          <Pressable
            key={t.label}
            onPress={() => router.push(t.href as any)}
            accessibilityRole="button"
            accessibilityLabel={`${t.label}. ${t.sub}`}
            style={({ pressed }) => [s.tile, t.wide && s.tileWide, pressed && { backgroundColor: theme.colors.surface2 }]}
          >
            <Text style={s.tileAr}>{t.ar}</Text>
            <View style={{ gap: 2 }}>
              <Text style={s.tileLabel}>{t.label}</Text>
              <Text style={s.tileSub}>{t.sub}</Text>
            </View>
          </Pressable>
        ))}
      </View>

      <Eyebrow style={{ marginTop: 6 }}>Settings</Eyebrow>
      <View style={s.list}>
        <Row title="Prayer reminders" sub="Time-sensitive alerts with “I prayed” and “Verify now”">
          <Toggle value={notify} onPress={toggleNotify} accessibilityLabel="Prayer reminders" />
        </Row>
        <Row
          title="Heads-up before prayer"
          sub="A quiet alert before each salah"
          onPress={notify ? cycleReminder : undefined}
          dim={!notify}
        >
          <Text style={s.value}>{reminder ? `${reminder} min` : "Off"}</Text>
        </Row>
        <Row title="Period Pause" sub="Hold your streak and silence reminders. No guilt.">
          <Toggle value={paused} onPress={togglePause} activeColor={theme.colors.gold} accessibilityLabel="Period Pause" />
        </Row>
        <Row title="Ramadan mode" sub="Iftar and suhoor countdowns on Today" last>
          <Toggle value={ramadan} onPress={toggleRamadan} accessibilityLabel="Ramadan mode" />
        </Row>
      </View>

      <Pressable style={s.signout} onPress={confirmSignOut} accessibilityRole="button">
        <Text style={s.signoutText}>Sign out</Text>
      </Pressable>
    </ScrollView>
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
  content: { paddingHorizontal: 20, paddingTop: 62, paddingBottom: 120, gap: 12 },
  profile: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  avatarText: { color: theme.colors.bg, fontWeight: "800", fontSize: 20 },
  name: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30, color: theme.colors.text },
  plan: { fontSize: 13, color: "rgba(242,246,244,0.6)" },

  upsell: {
    overflow: "hidden",
    borderRadius: 22,
    padding: 16,
    backgroundColor: "#2A2E20",
    borderWidth: 1,
    borderColor: "rgba(230,193,120,0.4)",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  upsellTitle: { fontWeight: "800", color: theme.colors.gold },
  upsellSub: { fontSize: 13, color: "rgba(242,246,244,0.75)" },
  chev: { color: theme.colors.gold, fontSize: 22 },

  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: {
    width: "48.4%",
    flexGrow: 1,
    backgroundColor: theme.colors.surface,
    borderRadius: 22,
    padding: 16,
    minHeight: 96,
    justifyContent: "space-between",
    gap: 10,
  },
  tileWide: { width: "100%", minHeight: 0, flexDirection: "row", alignItems: "center", justifyContent: "flex-start", gap: 16 },
  tileAr: { fontSize: 24, color: theme.colors.gold, lineHeight: 32 },
  tileLabel: { fontWeight: "700", fontSize: 15, color: theme.colors.text },
  tileSub: { fontSize: 12, color: "rgba(242,246,244,0.65)" },

  list: { backgroundColor: theme.colors.surface, borderRadius: 22 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: theme.colors.surface2 },
  rowTitle: { fontWeight: "600", color: theme.colors.text, fontSize: 15 },
  rowSub: { fontSize: 12, lineHeight: 16, color: "rgba(242,246,244,0.65)" },
  value: { color: theme.colors.primary, fontWeight: "700" },

  signout: { alignItems: "center", padding: 14 },
  signoutText: { color: theme.colors.danger, fontWeight: "600" },
});
