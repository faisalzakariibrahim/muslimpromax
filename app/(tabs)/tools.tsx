import { useCallback, useState } from "react";
import { useTopPad } from "@/lib/insets";
import { View, Text, StyleSheet, ScrollView } from "react-native";
import { router, useFocusEffect } from "expo-router";
import * as Location from "expo-location";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "@/lib/theme";
import { Icon, IconName, fonts } from "@/lib/ui";
import { NightSky } from "@/lib/NightSky";
import { GlassCard } from "@/lib/glass";
import { Appear, PressableScale } from "@/lib/motion";
import { qiblaDirection } from "@/lib/prayerTimes";
import { cardinal, norm } from "@/features/qibla/qibla";
import ScreenTime from "@modules/screen-time";
import { PlusBadge } from "@/features/plus/PlusBadge";

type Tool = { ar: string; label: string; sub: string; href: string; icon: IconName; tint: string; soon?: boolean; plus?: boolean };

export default function Tools() {
  const topPad = useTopPad(64);
  const [qibla, setQibla] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      // Live bearing only if location is already allowed (no prompt from here).
      Location.getForegroundPermissionsAsync()
        .then(async ({ granted }) => {
          if (!granted) return;
          const pos = await Location.getLastKnownPositionAsync();
          if (!pos) return;
          const b = Math.round(norm(qiblaDirection(pos.coords.latitude, pos.coords.longitude)));
          setQibla(`${b}° ${cardinal(b)}`);
        })
        .catch(() => {});
    }, [])
  );

  const sel = ScreenTime.getSelectionSummary();
  const blocked = sel.applications + sel.categories;
  const focusSub = !ScreenTime.isSupported()
    ? "Locks distracting apps at prayer time"
    : blocked
      ? `Locking ${blocked} ${blocked === 1 ? "item" : "items"} at prayer time`
      : "Choose apps to pause at prayer time";

  const tools: Tool[] = [
    { ar: "تسبيح", label: "Tasbih", sub: "Dhikr beads", href: "/tasbih", icon: "beads", tint: "#3DDC97" },
    { ar: "القبلة", label: "Qibla", sub: qibla ?? "Compass to Makkah", href: "/qibla", icon: "compass", tint: "#A99BFF" },
    { ar: "القرآن", label: "Qur'an", sub: "114 surahs · offline", href: "/quran", icon: "book", tint: "#8EC5FF" },
    { ar: "دعاء", label: "Dua & Adhkar", sub: "Hisnul Muslim", href: "/dua", icon: "hands", tint: "#F4CD7E" },
    { ar: "حديث", label: "Hadith", sub: "Coming soon", href: "/hadith", icon: "scroll", tint: "#C9A0DC", soon: true },
    { ar: "إثبات", label: "Proof Mode", sub: "Verify with a photo", href: "/verify", icon: "proof", tint: "#F4CD7E", plus: true },
  ];

  return (
    <View style={s.wrap}>
      <NightSky mode="night" />
      <ScrollView contentContainerStyle={[s.content, { paddingTop: topPad }]} showsVerticalScrollIndicator={false}>
        <Appear i={0}>
          <Text style={s.kicker}>YOUR TOOLKIT</Text>
          <Text style={s.title}>Tools</Text>
          <Text style={s.legend}>
            Everything here is free, except items marked <Text style={{ color: theme.colors.gold, fontWeight: "800" }}>PLUS</Text>.
          </Text>
        </Appear>

        {/* Salah Focus hero */}
        <Appear i={1}>
          <PressableScale onPress={() => router.navigate("/focus")} accessibilityRole="button" accessibilityLabel={`Salah Focus. ${focusSub}`}>
            <View style={s.hero}>
              <LinearGradient
                colors={["#2B2470", "#1A3E66", "#155A5A"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <LinearGradient colors={["rgba(255,255,255,0.14)", "rgba(255,255,255,0)"]} locations={[0, 0.5]} style={StyleSheet.absoluteFill} />
              <Text style={s.heroAr}>تركيز</Text>
              <View style={s.heroIcon}>
                <Icon name="focus" size={26} color={theme.colors.primary} strokeWidth={2} />
              </View>
              <View style={{ gap: 4 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={s.heroTitle}>Salah Focus</Text>
                  <PlusBadge />
                </View>
                <Text style={s.heroSub}>{focusSub}</Text>
              </View>
              <View style={s.heroCta}>
                <Text style={s.heroCtaText}>Open</Text>
                <Icon name="chevron" size={14} color={theme.colors.bg} strokeWidth={2.4} />
              </View>
            </View>
          </PressableScale>
        </Appear>

        <View style={s.grid}>
          {tools.map((t, i) => (
            <Appear key={t.label} i={2 + i} style={s.cell}>
              <PressableScale
                onPress={() => router.push(t.href as any)}
                accessibilityRole="button"
                accessibilityLabel={`${t.label}. ${t.sub}`}
              >
                <GlassCard style={s.tile} radius={24}>
                  <Text style={[s.tileAr, { color: t.tint }]}>{t.ar}</Text>
                  <View style={[s.tileIcon, { backgroundColor: t.tint + "22", borderColor: t.tint + "55" }]}>
                    <Icon name={t.icon} size={22} color={t.tint} strokeWidth={1.9} />
                  </View>
                  <View style={{ gap: 2 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Text style={s.tileLabel}>{t.label}</Text>
                      {t.plus && <PlusBadge small />}
                    </View>
                    <Text style={s.tileSub} numberOfLines={1}>
                      {t.sub}
                    </Text>
                  </View>
                  {t.soon && (
                    <View style={s.soon}>
                      <Text style={s.soonText}>SOON</Text>
                    </View>
                  )}
                </GlassCard>
              </PressableScale>
            </Appear>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  content: { paddingHorizontal: 18, paddingTop: 64, paddingBottom: 130, gap: 14 },
  kicker: { fontSize: 11.5, fontWeight: "700", letterSpacing: 1.6, color: "rgba(245,247,255,0.55)" },
  title: { fontFamily: fonts.display, fontSize: 38, lineHeight: 44, color: theme.colors.text },
  legend: { fontSize: 13, color: "rgba(245,247,255,0.65)", marginTop: 2 },

  hero: {
    borderRadius: 28,
    overflow: "hidden",
    padding: 20,
    gap: 14,
    borderWidth: 1,
    borderColor: "rgba(61,220,151,0.3)",
    minHeight: 170,
    justifyContent: "flex-end",
  },
  heroAr: { position: "absolute", right: 18, top: 6, fontSize: 64, color: "rgba(255,255,255,0.08)" },
  heroIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(61,220,151,0.16)",
    borderWidth: 1,
    borderColor: "rgba(61,220,151,0.45)",
  },
  heroTitle: { fontFamily: fonts.display, fontSize: 26, color: theme.colors.text },
  heroSub: { fontSize: 14, color: "rgba(245,247,255,0.78)", marginRight: 92 },
  heroCta: {
    position: "absolute",
    right: 18,
    bottom: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  heroCtaText: { color: theme.colors.bg, fontWeight: "800", fontSize: 13 },

  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 },
  cell: { width: "48.2%" },
  tile: { minHeight: 150, justifyContent: "space-between", gap: 12, overflow: "hidden" },
  tileAr: { position: "absolute", right: 12, top: 4, fontSize: 30, opacity: 0.22 },
  tileIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", borderWidth: 1 },
  tileLabel: { fontWeight: "700", fontSize: 16, color: theme.colors.text },
  tileSub: { fontSize: 12.5, color: "rgba(245,247,255,0.62)" },
  soon: { position: "absolute", right: 12, bottom: 14, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, backgroundColor: "rgba(201,160,220,0.18)" },
  soonText: { fontSize: 11, fontWeight: "800", letterSpacing: 0.8, color: "#C9A0DC" },
});
