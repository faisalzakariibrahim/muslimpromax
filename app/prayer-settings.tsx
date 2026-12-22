/**
 * Prayer times & adhan settings: calculation method, Asr school, manual
 * minute adjustments, adhan per prayer, reciters, and a comparison with the
 * AlAdhan API. Everything is stored on the device.
 */
import { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator } from "react-native";
import { router } from "expo-router";
import * as Location from "expo-location";
import { theme } from "@/lib/theme";
import { fonts, Eyebrow, Toggle, Icon } from "@/lib/ui";
import { EmeraldSky } from "@/lib/EmeraldSky";
import { ArtClock, ArtIcon } from "@/features/tools/ArtTile";
import { GlassCard, GlassButton } from "@/lib/glass";
import { haptic, PressableScale } from "@/lib/motion";
import { clockTime, PRAYER_LABEL } from "@/lib/skin";
import { METHOD_LABEL, MethodKey, PRAYERS, PrayerName, prayerTimesFor, recommendedMethod, recommendedMadhab } from "@/lib/prayerTimes";
import { fetchAladhanTimes, compareTimes } from "@/lib/aladhan";
import {
  usePrayerSettings,
  setPrayerSettings,
  toConfig,
  effectiveMethod,
  effectiveMadhab,
  getPrayerSettings,
  PrayerSettings,
  ReciterId,
} from "@/features/prayer/prayerSettings";
import { RECITERS, playAdhan, stopAdhan } from "@/features/prayer/adhanAudio";
import { Segmented } from "@/features/notifications/VoiceSettings";
import { schedulePrayerNotifications } from "@/features/notifications/prayerNotifications";
import { armForToday } from "@/features/blocking/salahFocus";

const METHODS = Object.keys(METHOD_LABEL) as MethodKey[];

export default function PrayerSettingsScreen() {
  const s = usePrayerSettings();
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [place, setPlace] = useState<string | null>(null);
  const [showMethods, setShowMethods] = useState(false);
  const [previewing, setPreviewing] = useState<ReciterId | null>(null);
  const [check, setCheck] = useState<{ state: "idle" | "loading" | "done" | "error"; diff?: Record<PrayerName, number> }>({
    state: "idle",
  });
  const resched = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    // Find where the user is (asks once if needed); the country drives the automatic settings.
    (async () => {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) return;
      const p =
        (await Location.getLastKnownPositionAsync()) ??
        (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      if (!p) return;
      const { latitude, longitude } = p.coords;
      setCoords({ lat: latitude, lng: longitude });
      const [g] = await Location.reverseGeocodeAsync({ latitude, longitude }).catch(() => []);
      if (g) {
        setPlace([g.city ?? g.subregion ?? g.region, g.country].filter(Boolean).join(", "));
        if (g.isoCountryCode && (await getPrayerSettings()).country !== g.isoCountryCode) {
          setPrayerSettings({ country: g.isoCountryCode });
        }
      }
    })().catch(() => {});
    return () => {
      stopAdhan();
      clearTimeout(resched.current);
    };
  }, []);

  if (!s) return <View style={st.wrap} />;

  /** Save, then re-plan alerts and Focus windows once the user stops tapping. */
  const update = (p: Partial<PrayerSettings>) => {
    setPrayerSettings(p);
    setCheck({ state: "idle" });
    clearTimeout(resched.current);
    resched.current = setTimeout(() => {
      schedulePrayerNotifications().catch(() => {});
      armForToday().catch(() => {});
    }, 900);
  };

  const times = coords ? prayerTimesFor(coords.lat, coords.lng, new Date(), toConfig(s)) : null;

  const preview = (id: ReciterId) => {
    haptic("light");
    if (previewing === id) {
      stopAdhan();
      setPreviewing(null);
      return;
    }
    setPreviewing(id);
    playAdhan(id, () => setPreviewing(null)).catch(() => setPreviewing(null));
  };

  const runCheck = async () => {
    if (!coords || !times) return;
    setCheck({ state: "loading" });
    try {
      const ref = await fetchAladhanTimes(coords.lat, coords.lng, new Date(), toConfig(s));
      setCheck({ state: "done", diff: compareTimes(times, ref) });
    } catch {
      setCheck({ state: "error" });
    }
  };

  const methodLabel =
    s.method === "auto"
      ? `Automatic · ${METHOD_LABEL[recommendedMethod(s.country)]}`
      : METHOD_LABEL[s.method];

  return (
    <View style={st.wrap}>
      <EmeraldSky />
      <ArtClock>
      <ScrollView contentContainerStyle={st.content} showsVerticalScrollIndicator={false}>
        <View style={st.header}>
          <ArtIcon id="salat" size={44} />
          <Text style={st.title}>Prayer times & adhan</Text>
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Close" hitSlop={12}>
            <Text style={st.close}>Done</Text>
          </Pressable>
        </View>

        <GlassCard style={st.auto} tint="rgba(61,220,151,0.08)">
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Icon name="location" size={16} color={theme.colors.primary} strokeWidth={2} />
            <Text style={st.autoTitle}>Automatic for {place ?? (s.country ? s.country : "your location")}</Text>
          </View>
          <Text style={st.autoLine}>Method · {METHOD_LABEL[effectiveMethod(s)]}{s.method === "auto" ? "" : " (you chose)"}</Text>
          <Text style={st.autoLine}>
            Asr · {effectiveMadhab(s) === "hanafi" ? "Hanafi" : "Standard"}
            {s.madhab === "auto" ? "" : " (you chose)"}
          </Text>
          {coords && Math.abs(coords.lat) > 48 && (
            <Text style={st.autoLine}>High latitude · Fajr and Isha adjusted for long summer twilight</Text>
          )}
          <Text style={st.autoNote}>Updates when you travel. Change anything below to override it.</Text>
        </GlassCard>

        <Eyebrow style={st.eyebrow}>Calculation</Eyebrow>
        <GlassCard padded={false}>
          <Pressable onPress={() => setShowMethods((v) => !v)} style={st.row} accessibilityRole="button">
            <View style={{ flex: 1 }}>
              <Text style={st.rowTitle}>Method</Text>
              <Text style={st.rowSub}>{methodLabel}</Text>
            </View>
            <Text style={st.chev}>{showMethods ? "⌃" : "⌄"}</Text>
          </Pressable>
          {showMethods && (
            <View style={st.methods}>
              {(["auto", ...METHODS] as const).map((m) => {
                const on = s.method === m;
                return (
                  <PressableScale
                    key={m}
                    scaleTo={0.98}
                    onPress={() => {
                      update({ method: m });
                      setShowMethods(false);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    style={st.methodRow}
                  >
                    <Text style={[st.methodText, on && { color: theme.colors.primary }]}>
                      {m === "auto" ? `Automatic (by country) · ${METHOD_LABEL[recommendedMethod(s.country)]}` : METHOD_LABEL[m]}
                    </Text>
                    {on && <Text style={st.check}>✓</Text>}
                  </PressableScale>
                );
              })}
            </View>
          )}
          <View style={[st.row, st.border]}>
            <View style={{ flex: 1 }}>
              <Text style={st.rowTitle}>Asr time</Text>
              <Text style={st.rowSub}>
                Automatic follows your country ({recommendedMadhab(s.country) === "hanafi" ? "Hanafi" : "Standard"}). Hanafi starts Asr later.
              </Text>
            </View>
          </View>
          <View style={{ paddingHorizontal: 16, paddingBottom: 14 }}>
            <Segmented
              value={s.madhab}
              onChange={(v) => update({ madhab: v })}
              options={[
                { value: "auto", label: "Automatic" },
                { value: "shafi", label: "Standard" },
                { value: "hanafi", label: "Hanafi" },
              ]}
            />
          </View>
        </GlassCard>

        <Eyebrow style={st.eyebrow}>Fine-tune (optional)</Eyebrow>
        <Text style={st.fineNote}>
          Times are already set for your location. Use these only to match your local mosque, in minutes.
        </Text>
        <GlassCard padded={false}>
          {PRAYERS.map((p, i) => {
            const v = s.adjustments[p];
            const step = (d: number) => {
              haptic("selection");
              update({ adjustments: { ...s.adjustments, [p]: Math.max(-30, Math.min(30, v + d)) } });
            };
            return (
              <View key={p} style={[st.row, i > 0 && st.border]}>
                <ArtIcon id={p} size={38} />
                <View style={{ flex: 1 }}>
                  <Text style={st.rowTitle}>{PRAYER_LABEL[p]}</Text>
                  <Text style={st.rowSub}>{times ? clockTime(times[p]) : "Allow location to preview"}</Text>
                </View>
                <Pressable onPress={() => step(-1)} style={st.stepBtn} accessibilityLabel={`${PRAYER_LABEL[p]} one minute earlier`}>
                  <Text style={st.stepText}>−</Text>
                </Pressable>
                <Text style={[st.stepVal, v !== 0 && { color: theme.colors.gold }]}>{v > 0 ? `+${v}` : v}</Text>
                <Pressable onPress={() => step(1)} style={st.stepBtn} accessibilityLabel={`${PRAYER_LABEL[p]} one minute later`}>
                  <Text style={st.stepText}>+</Text>
                </Pressable>
              </View>
            );
          })}
        </GlassCard>

        <Eyebrow style={st.eyebrow}>Adhan</Eyebrow>
        <GlassCard padded={false}>
          {PRAYERS.map((p, i) => (
            <View key={p} style={[st.row, i > 0 && st.border]}>
              <ArtIcon id={p} size={38} />
              <Text style={[st.rowTitle, { flex: 1 }]}>{PRAYER_LABEL[p]}</Text>
              <Toggle
                value={s.adhan[p]}
                onPress={() => update({ adhan: { ...s.adhan, [p]: !s.adhan[p] } })}
                accessibilityLabel={`Adhan for ${PRAYER_LABEL[p]}`}
              />
            </View>
          ))}
          <Text style={st.hint}>
            Prayers with the adhan off still get a chime. Choose “Adhan” under You → Prayer alert sound to use it.
          </Text>
        </GlassCard>

        <Eyebrow style={st.eyebrow}>Reciter</Eyebrow>
        <GlassCard padded={false}>
          {RECITERS.filter((r) => !r.fajrOnly).map((r, i) => (
            <ReciterRow
              key={r.id}
              name={r.name}
              note={r.note}
              selected={s.reciter === r.id}
              playing={previewing === r.id}
              onSelect={() => update({ reciter: r.id as PrayerSettings["reciter"] })}
              onPreview={() => preview(r.id)}
              border={i > 0}
            />
          ))}
        </GlassCard>

        <Eyebrow style={st.eyebrow}>Fajr adhan</Eyebrow>
        <GlassCard padded={false}>
          {RECITERS.map((r, i) => (
            <ReciterRow
              key={r.id}
              name={r.name}
              note={r.fajrOnly ? `${r.note} · includes “prayer is better than sleep”` : r.note}
              selected={s.fajrReciter === r.id}
              playing={previewing === r.id}
              onSelect={() => update({ fajrReciter: r.id })}
              onPreview={() => preview(r.id)}
              border={i > 0}
            />
          ))}
        </GlassCard>

        <Eyebrow style={st.eyebrow}>Check my times</Eyebrow>
        <GlassCard style={{ gap: 12 }}>
          <Text style={st.rowSub}>
            Compare today's times with AlAdhan (aladhan.com) for {METHOD_LABEL[effectiveMethod(s)]}. Your times are calculated on
            this phone and work offline.
          </Text>
          {check.state === "loading" && <ActivityIndicator color={theme.colors.gold} />}
          {check.state === "error" && <Text style={[st.rowSub, { color: theme.colors.danger }]}>Couldn't reach AlAdhan. Try again later.</Text>}
          {check.state === "done" && check.diff && (
            <View style={{ gap: 6 }}>
              {PRAYERS.map((p) => {
                const d = check.diff![p];
                const ok = Math.abs(d) <= 2;
                return (
                  <View key={p} style={st.diffRow}>
                    <Text style={st.rowTitle}>{PRAYER_LABEL[p]}</Text>
                    <Text style={[st.diff, { color: ok ? theme.colors.primary : theme.colors.gold }]}>
                      {d === 0 ? "Same" : `${d > 0 ? "+" : ""}${d} min`} {ok ? "✓" : ""}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
          <GlassButton
            label={coords ? "Compare with AlAdhan" : "Allow location first"}
            onPress={runCheck}
            disabled={!coords || check.state === "loading"}
          />
        </GlassCard>

        <Pressable onPress={() => router.push("/credits")} style={st.creditsLink} accessibilityRole="link">
          <Icon name="scroll" size={14} color="rgba(245,247,255,0.6)" />
          <Text style={st.creditsText}>Credits & licenses</Text>
        </Pressable>
      </ScrollView>
      </ArtClock>
    </View>
  );
}

function ReciterRow({
  name,
  note,
  selected,
  playing,
  onSelect,
  onPreview,
  border,
}: {
  name: string;
  note: string;
  selected: boolean;
  playing: boolean;
  onSelect: () => void;
  onPreview: () => void;
  border: boolean;
}) {
  return (
    <View style={[st.row, border && st.border]}>
      <Pressable onPress={onSelect} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10 }} accessibilityRole="radio" accessibilityState={{ selected }}>
        <View style={[st.radio, selected && st.radioOn]} />
        <View style={{ flex: 1 }}>
          <Text style={st.rowTitle}>{name}</Text>
          <Text style={st.rowSub}>{note}</Text>
        </View>
      </Pressable>
      <PressableScale onPress={onPreview} scaleTo={0.88} feedback={null} accessibilityRole="button" accessibilityLabel={playing ? `Stop ${name}` : `Play ${name}`} style={st.play}>
        <Text style={st.playText}>{playing ? "■" : "▶"}</Text>
      </PressableScale>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  content: { ...theme.column, paddingHorizontal: 18, paddingTop: 28, paddingBottom: 60, gap: 8 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 6 },
  title: { fontFamily: fonts.display, fontSize: 25, lineHeight: 29, color: theme.colors.text, flex: 1 },
  close: { color: theme.colors.primary, fontWeight: "700", fontSize: 16 },
  eyebrow: { marginTop: 14, marginBottom: 4 },
  auto: { gap: 6, borderColor: "rgba(61,220,151,0.35)" },
  autoTitle: { color: theme.colors.text, fontWeight: "700", fontSize: 15, flex: 1 },
  autoLine: { color: "rgba(245,247,255,0.8)", fontSize: 13.5 },
  autoNote: { color: "rgba(245,247,255,0.5)", fontSize: 12, marginTop: 2 },
  fineNote: { color: "rgba(245,247,255,0.55)", fontSize: 12.5, lineHeight: 17, marginBottom: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 13, paddingHorizontal: 16 },
  border: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(255,255,255,0.1)" },
  rowTitle: { color: theme.colors.text, fontWeight: "600", fontSize: 15 },
  rowSub: { color: "rgba(245,247,255,0.6)", fontSize: 12.5, lineHeight: 17, marginTop: 1 },
  chev: { color: "rgba(245,247,255,0.6)", fontSize: 18 },
  methods: { paddingHorizontal: 8, paddingBottom: 8 },
  methodRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, paddingHorizontal: 10, borderRadius: 12 },
  methodText: { flex: 1, color: theme.colors.text, fontSize: 14 },
  check: { color: theme.colors.primary, fontWeight: "900" },
  stepBtn: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.08)" },
  stepText: { color: theme.colors.text, fontSize: 18, fontWeight: "600" },
  stepVal: { width: 34, textAlign: "center", color: theme.colors.text, fontWeight: "700", fontVariant: ["tabular-nums"] },
  hint: { color: "rgba(245,247,255,0.5)", fontSize: 12, lineHeight: 17, paddingHorizontal: 16, paddingBottom: 14 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: "rgba(245,247,255,0.35)" },
  radioOn: { borderColor: theme.colors.primary, backgroundColor: theme.colors.primary },
  play: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(244,205,126,0.14)",
    borderWidth: 1,
    borderColor: "rgba(244,205,126,0.45)",
  },
  playText: { color: theme.colors.gold, fontSize: 13 },
  diffRow: { flexDirection: "row", justifyContent: "space-between" },
  diff: { fontWeight: "700", fontVariant: ["tabular-nums"] },
  creditsLink: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, padding: 18 },
  creditsText: { color: "rgba(245,247,255,0.6)", fontWeight: "600" },
});
