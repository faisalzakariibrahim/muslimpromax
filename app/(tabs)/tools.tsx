import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import * as Clipboard from "expo-clipboard";
import * as Location from "expo-location";
import { LinearGradient } from "expo-linear-gradient";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { theme } from "@/lib/theme";
import { useTone } from "@/lib/tone";
import { Icon, fonts } from "@/lib/ui";
import { GlassCard } from "@/lib/glass";
import { Appear, PressableScale } from "@/lib/motion";
import { nextPrayer, prayerTimesFor, qiblaDirection } from "@/lib/prayerTimes";
import { prayerTimesWithFallback } from "@/lib/aladhan";
import { PRAYER_LABEL } from "@/lib/skin";
import { WEB_URL } from "@/lib/webUrl";
import { getPrayerSettings, toConfig } from "@/features/prayer/prayerSettings";
import { cardinal, norm } from "@/features/qibla/qibla";
import { loadToday } from "@/features/content/tasbih";
import { LogoArt } from "@/features/tools/art";
import { ScreenSky } from "@/lib/KaabaSky";
import { ArtClock, ArtIcon } from "@/features/tools/ArtTile";
import { Tool, ToolGrid } from "@/features/tools/ToolGrid";
import { loadOrder, mergeOrder, resetOrder, saveOrder } from "@/features/tools/order";
import ScreenTime from "@modules/screen-time";
import { PlusBadge } from "@/features/plus/PlusBadge";
import { FEATURES } from "@/lib/features";
import { visibleTools } from "@/features/tools/visible";

const clockTime = (d: Date) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** The next prayer from here, reading tomorrow's timetable once Isha has passed. */
async function upcoming(lat: number, lng: number): Promise<string | null> {
  const cfg = toConfig(await getPrayerSettings());
  const now = new Date();
  const today = await prayerTimesWithFallback(lat, lng, now, cfg);
  if (!today) return null;
  let next = nextPrayer(today.times, now);
  if (next.at <= now) next = { name: "fajr", at: prayerTimesFor(lat, lng, new Date(now.getTime() + 86_400_000), cfg).fajr };
  return `${PRAYER_LABEL[next.name]} ${clockTime(next.at)}`;
}

export default function Tools() {
  const [bearing, setBearing] = useState<number | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [counted, setCounted] = useState(0);
  const [order, setOrder] = useState<string[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const flash = (msg: string) => {
    clearTimeout(toastTimer.current);
    setToast(msg);
    toastTimer.current = setTimeout(() => setToast(null), 2400);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  useFocusEffect(
    useCallback(() => {
      let here = true;
      const refresh = async () => {
        loadToday().then((n) => here && setCounted(n));
        // Only if location is already allowed (no prompt from here).
        const { granted } = await Location.getForegroundPermissionsAsync();
        if (!granted) return;
        const pos = (await Location.getLastKnownPositionAsync()) ?? (await Location.getCurrentPositionAsync({}));
        const { latitude, longitude } = pos.coords;
        const line = await upcoming(latitude, longitude);
        if (!here) return;
        setBearing(Math.round(norm(qiblaDirection(latitude, longitude))));
        setNext(line);
      };
      refresh().catch(() => {});
      const timer = setInterval(() => refresh().catch(() => {}), 60_000);
      return () => {
        here = false;
        clearInterval(timer);
        setEditing(false);
      };
    }, [])
  );

  const shareApp = async () => {
    const message = `Prayer times, Qur'an, dua and Prayer Circles in one place: ${WEB_URL}`;
    if (Platform.OS !== "web" || "share" in navigator) return void Share.share({ message }).catch(() => {});
    const ok = await Clipboard.setStringAsync(message).catch(() => false);
    flash(ok ? "Link copied. Paste it anywhere to share." : `Share this link: ${WEB_URL}`);
  };

  const go = (href: string) => () => router.push(href as any);
  const tab = (href: string) => () => router.navigate(href as any);
  const soon = (id: Tool["id"], label: string): Tool => ({ id, label, soon: true, onPress: () => flash(`${label} is coming soon`) });

  const tools: Tool[] = visibleTools([
    { id: "tasbih", label: "Tasbih", info: counted ? `${counted.toLocaleString()} today` : null, onPress: go("/tasbih") },
    { id: "qibla", label: "Qibla", info: bearing === null ? null : `${bearing}° ${cardinal(bearing)}`, onPress: go("/qibla") },
    { id: "quran", label: "Qur'an", onPress: go("/quran") },
    { id: "dua", label: "Dua & Adhkar", onPress: go("/dua") },
    { id: "hadith", label: "Hadith", soon: true, onPress: go("/hadith") },
    { id: "salat", label: "Salat Times", info: next, onPress: tab("/(tabs)") },
    { id: "evening", label: "Evening Duas", onPress: go("/dua/s-evening-dhikr") },
    soon("names", "Asmaul Husna"),
    soon("library", "Islamic Library"),
    soon("hajj", "Hajj & Umrah"),
    soon("fasting", "Fasting"),
    soon("translation", "Translation"),
    soon("night", "Night Mode"),
    { id: "settings", label: "Settings", onPress: tab("/more") },
    soon("mosques", "Mosques"),
    soon("notes", "Notes"),
    { id: "premium", label: "Premium", onPress: go("/paywall") },
    { id: "share", label: "Share", onPress: shareApp },
    soon("support", "Support"),
  ] as Tool[], FEATURES);
  const ids = tools.map((t) => t.id).join();
  const standard = useMemo(() => ids.split(","), [ids]);

  useEffect(() => {
    loadOrder(standard).then(setOrder);
  }, [standard]);

  const reorder = useCallback((o: string[]) => {
    setOrder(o);
    saveOrder(o);
  }, []);
  const startEditing = useCallback(() => setEditing(true), []);
  const art = useMemo(() => ({ bearing }), [bearing]);

  const sel = ScreenTime.getSelectionSummary();
  const blocked = sel.applications + sel.categories;
  const focusSub = !ScreenTime.isSupported()
    ? "Locks distracting apps at prayer time"
    : blocked
      ? `Locking ${blocked} ${blocked === 1 ? "item" : "items"} at prayer time`
      : "Choose apps to pause at prayer time";

  const tone = useTone();
  return (
    <View style={s.wrap}>
      <ScreenSky />

      <ArtClock>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <Appear i={0}>
          <View style={s.header}>
            <PressableScale onPress={tab("/(tabs)")} accessibilityRole="button" accessibilityLabel="Muslim Pro Max. Go to Today" style={[s.logo, { borderColor: tone.edge }]}>
              <LogoArt />
            </PressableScale>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.title}>Tools</Text>
              <Text style={s.hint}>{editing ? "Drag an icon to a new place." : "Hold an icon to move it."}</Text>
              <View style={s.actions}>
                <Pressable onPress={() => setEditing((e) => !e)} accessibilityRole="button" hitSlop={8} style={[s.pill, editing && { backgroundColor: tone.accent, borderColor: tone.accent }]}>
                  <Text style={[s.pillText, editing && { color: theme.colors.bg }]}>{editing ? "Done" : "Rearrange"}</Text>
                </Pressable>
                {editing && (
                  <Pressable
                    onPress={() => {
                      resetOrder();
                      setOrder(mergeOrder(null, standard));
                    }}
                    accessibilityRole="button"
                    hitSlop={8}
                    style={s.pill}
                  >
                    <Text style={s.pillText}>Reset order</Text>
                  </Pressable>
                )}
              </View>
            </View>
          </View>
        </Appear>

        <Appear i={1}>
          {order && <ToolGrid {...{ tools, order, editing, art }} onReorder={reorder} onEdit={startEditing} />}
        </Appear>

        {/* Salah Focus hero */}
        {FEATURES.appLocking && (
        <Appear i={2}>
          <PressableScale onPress={() => router.navigate("/focus")} accessibilityRole="button" accessibilityLabel={`Salah Focus. ${focusSub}`}>
            <View style={[s.hero, { borderColor: tone.edge }]}>
              <LinearGradient
                colors={[tone.card[3], tone.card[1], "rgba(244,205,126,0.22)"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <LinearGradient colors={["rgba(255,255,255,0.14)", "rgba(255,255,255,0)"]} locations={[0, 0.5]} style={StyleSheet.absoluteFill} />
              <Text style={s.heroAr}>تركيز</Text>
              <ArtIcon id="focus" size={56} />
              <View style={{ gap: 4 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={s.heroTitle}>Salah Focus</Text>
                  <PlusBadge />
                </View>
                <Text style={s.heroSub}>{focusSub}</Text>
              </View>
              <View style={[s.heroCta, { backgroundColor: tone.accent }]}>
                <Text style={s.heroCtaText}>Open</Text>
                <Icon name="chevron" size={14} color={theme.colors.bg} strokeWidth={2.4} />
              </View>
            </View>
          </PressableScale>
        </Appear>
        )}

        <Appear i={3}>
          <PressableScale onPress={go("/verify")} accessibilityRole="button" accessibilityLabel="Proof Mode. Verify a prayer with a photo">
            <GlassCard style={s.proof} radius={24}>
              <ArtIcon id="proof" size={48} />
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Text style={s.proofTitle}>Proof Mode</Text>
                  <PlusBadge small />
                </View>
                <Text style={s.proofSub}>Verify a prayer with a photo</Text>
              </View>
              <Icon name="chevron" size={16} color="rgba(245,247,255,0.6)" strokeWidth={2.2} />
            </GlassCard>
          </PressableScale>
        </Appear>
      </ScrollView>
      </ArtClock>

      {toast && (
        <Animated.View entering={FadeInDown.springify().damping(16)} exiting={FadeOutDown.duration(200)} style={s.toastWrap} pointerEvents="none">
          <GlassCard radius={999} style={{ paddingVertical: 12, paddingHorizontal: 18 }} tint="rgba(255,255,255,0.12)">
            <Text style={s.toast} accessibilityLiveRegion="polite">
              {toast}
            </Text>
          </GlassCard>
        </Animated.View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  content: { width: "100%", maxWidth: 760, alignSelf: "center", paddingHorizontal: 16, paddingTop: 60, paddingBottom: 130, gap: 18 },
  header: { flexDirection: "row", alignItems: "center", gap: 16 },
  logo: {
    width: 116,
    height: 116,
    borderRadius: 29,
    overflow: "hidden",
    borderWidth: 1.5,
  },
  title: { fontFamily: fonts.display, fontSize: 38, lineHeight: 44, color: theme.colors.text },
  hint: { fontSize: 14, color: theme.colors.textDim },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  pill: { borderRadius: 999, paddingVertical: 7, paddingHorizontal: 14, borderWidth: 1, borderColor: theme.colors.glassBorder },
  pillText: { fontSize: 13, fontWeight: "700", color: theme.colors.text },

  hero: {
    borderRadius: 28,
    overflow: "hidden",
    padding: 20,
    gap: 14,
    borderWidth: 1,
    minHeight: 170,
    justifyContent: "flex-end",
  },
  heroAr: { position: "absolute", right: 18, top: 6, fontSize: 64, color: "rgba(255,255,255,0.08)" },
  heroTitle: { fontFamily: fonts.display, fontSize: 26, color: theme.colors.text },
  heroSub: { fontSize: 14, color: "rgba(245,247,255,0.78)", marginRight: 92 },
  heroCta: {
    position: "absolute",
    right: 18,
    bottom: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  heroCtaText: { color: theme.colors.bg, fontWeight: "800", fontSize: 13 },

  proof: { flexDirection: "row", alignItems: "center", gap: 14 },
  proofTitle: { fontWeight: "700", fontSize: 16, color: theme.colors.text },
  proofSub: { fontSize: 13, color: "rgba(245,247,255,0.7)" },

  toastWrap: { position: "absolute", left: 24, right: 24, bottom: 120, alignItems: "center" },
  toast: { color: theme.colors.text, fontWeight: "600", fontSize: 14, textAlign: "center" },
});
