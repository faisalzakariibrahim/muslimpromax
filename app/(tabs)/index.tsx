import { useEffect, useState, useCallback, useRef } from "react";
import { View, Text, Pressable, StyleSheet, ScrollView, Alert } from "react-native";
import * as Location from "expo-location";
import { router, useFocusEffect } from "expo-router";
import Svg, { G, Path, Line, Circle as SvgCircle, Text as SvgText } from "react-native-svg";
import { theme } from "@/lib/theme";
import { prayerTimesFor, DEFAULT_CONFIG, PRAYERS, PrayerName, currentPrayer } from "@/lib/prayerTimes";
import {
  SKY,
  PRAYER_LABEL,
  MARKS,
  ARC_PATH,
  arcDots,
  arcPoint,
  sunT,
  countdown,
  clockTime,
  dayLabel,
  hijriLabel,
  rowState,
} from "@/lib/skin";
import { SkyGradient, TilePattern, Pill, Eyebrow, fonts } from "@/lib/ui";
import { computeNoor } from "@/features/companion/noor";
import { NoorLantern } from "@/features/companion/NoorLantern";
import { readShieldCounters } from "@/features/blocking/salahFocus";
import { logPrayer, todaysPrayers, recomputeStreak } from "@/features/prayer/prayerLog";
import { myCircles } from "@/features/circle/circle";
import { supabase } from "@/lib/supabase";
import ScreenTime from "@modules/screen-time";
import { getAppPrefs } from "@/features/settings/appPrefs";

type Logged = Record<string, { status: string; verified: boolean }>;

const ON_TIME_MS = 30 * 60_000;
const DOTS = arcDots();

export default function Today() {
  const [times, setTimes] = useState<Record<PrayerName, Date> | null>(null);
  const [logged, setLogged] = useState<Logged>({});
  const [streak, setStreak] = useState(0);
  const [name, setName] = useState("");
  const [paused, setPaused] = useState(false);
  const [markColor, setMarkColor] = useState(MARKS[0]);
  const [ramadan, setRamadan] = useState(false);
  const [circleName, setCircleName] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const flash = (msg: string) => {
    clearTimeout(toastTimer.current);
    setToast(msg);
    toastTimer.current = setTimeout(() => setToast(null), 2400);
  };

  const load = useCallback(async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status === "granted") {
      const pos =
        (await Location.getLastKnownPositionAsync()) ?? (await Location.getCurrentPositionAsync({}));
      setTimes(prayerTimesFor(pos.coords.latitude, pos.coords.longitude, new Date(), DEFAULT_CONFIG));
    }
    const today = await todaysPrayers().catch(() => []);
    const map: Logged = {};
    today.forEach((p: any) => (map[p.name] = { status: p.status, verified: !!p.verified }));
    setLogged(map);
    setStreak(await recomputeStreak().catch(() => 0));

    const { data: u } = await supabase.auth.getUser();
    if (u.user) {
      const { data: prof } = await supabase
        .from("profiles")
        .select("*") // tolerant of databases that predate newer columns
        .eq("id", u.user.id)
        .single();
      setName(prof?.display_name ?? "");
      setPaused(!!prof?.period_pause);
      if (prof?.mark_color) setMarkColor(prof.mark_color);
    }
    const circles = await myCircles().catch(() => []);
    setCircleName(circles[0]?.name ?? null);
    setRamadan((await getAppPrefs()).ramadan);
  }, []);

  // Reload whenever Today regains focus (e.g. back from a celebration or Proof Mode).
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // The countdown and the sun both move in real time.
  useEffect(() => {
    const iv = setInterval(() => setNow(new Date()), 1000);
    return () => {
      clearInterval(iv);
      clearTimeout(toastTimer.current);
    };
  }, []);

  const counters = readShieldCounters();
  const values = Object.values(logged);
  const noorFor = (l: Logged, st: number) => {
    const v = Object.values(l);
    return computeNoor({
      prayersOnTime: v.filter((x) => x.status === "on_time").length,
      prayersLate: v.filter((x) => x.status === "late").length,
      bypasses: counters.bypass,
      resists: counters.resist,
      blockedAppMinutes: Math.round(counters.blockedSeconds / 60),
      streak: st,
    });
  };
  const noor = noorFor(logged, streak);

  const mark = async (p: PrayerName) => {
    if (!times) return;
    if (paused) return flash("Period Pause is on. No need to log.");
    if (logged[p]) return flash(`${PRAYER_LABEL[p]} already logged`);
    if (now < times[p]) return flash(`${PRAYER_LABEL[p]} hasn't started yet`);
    const onTime = now.getTime() - times[p].getTime() < ON_TIME_MS;
    const status = onTime ? "on_time" : "late";
    try {
      // The celebration screen asks before sharing with the circle.
      await logPrayer({ name: p, scheduledAt: times[p], status, method: "honor", verified: false, share: false });
      const nextLogged = { ...logged, [p]: { status, verified: false } };
      setLogged(nextLogged);
      const newStreak = await recomputeStreak().catch(() => streak);
      setStreak(newStreak);
      const after = noorFor(nextLogged, newStreak).score;
      router.push({
        pathname: "/celebrate",
        params: {
          prayer: p,
          status,
          verified: "0",
          gain: String(after - noor.score),
          streak: String(newStreak),
          done: Object.keys(nextLogged).join(","),
        },
      });
    } catch (e: any) {
      Alert.alert("Could not log prayer", e.message);
    }
  };

  // Active window drives the sky; next prayer drives the countdown.
  const cur = times ? currentPrayer(times, now).name : "isha";
  const nextName: PrayerName | null = times ? PRAYERS.find((p) => times[p] > now) ?? null : null;
  let nextAt: Date | null = null;
  if (times) {
    nextAt = nextName ? times[nextName] : new Date(times.fajr.getTime() + 24 * 3600_000); // tomorrow's Fajr (approx.)
  }
  const secsLeft = nextAt ? (nextAt.getTime() - now.getTime()) / 1000 : 0;
  const sun = times ? arcPoint(sunT(times, now)) : null;

  const sel = ScreenTime.getSelectionSummary();
  const blocked = sel.applications + sel.categories;
  const focusNote = paused
    ? "Period Pause on"
    : blocked
      ? `Focus locks ${blocked} ${blocked === 1 ? "item" : "items"}`
      : "Focus not set up";

  const greeting = name ? `Assalamu alaikum, ${name}` : "Assalamu alaikum";
  const hijri = hijriLabel(now);
  const initial = (name.trim() || "Y")[0].toUpperCase();

  return (
    <View style={s.wrap}>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        {/* Sky that follows the prayer of the hour. */}
        <SkyGradient stops={SKY[cur]} style={s.sky} />
        <TilePattern opacity={0.14} style={s.sky} />

        <View style={s.header}>
          <View style={{ flex: 1 }}>
            <Text style={s.date}>
              {dayLabel(now)} · {greeting}
            </Text>
            {!!hijri && <Text style={s.hijri}>{hijri}</Text>}
          </View>
          <Pressable
            onPress={() => router.navigate("/more")}
            accessibilityRole="button"
            accessibilityLabel="Profile and settings"
            style={[s.avatar, { backgroundColor: markColor }]}
          >
            <Text style={s.avatarText}>{initial}</Text>
          </Pressable>
        </View>

        {paused && (
          <View style={s.pauseCard}>
            <Text style={s.pauseText}>
              <Text style={{ color: theme.colors.gold, fontWeight: "700" }}>Period Pause is on.</Text> Your
              streak is held and reminders are silent. No guilt.
            </Text>
          </View>
        )}

        {/* Noor */}
        <View style={s.hero}>
          <NoorLantern state={noor} size={160} />
          <Text style={s.score}>{noor.score}</Text>
          <Text style={s.mood}>Noor · {noor.mood}</Text>
          <Text style={s.message}>{noor.message}</Text>
          <View style={s.pills}>
            <Pill tone="gold">{streak}-day streak</Pill>
            <Pill>{values.length} of 5 today</Pill>
          </View>
        </View>

        {ramadan && times && (
          <View style={s.ramadan}>
            <View style={{ gap: 2 }}>
              <Text style={s.ramadanAr}>رمضان كريم</Text>
              <Text style={s.ramadanLabel}>
                {now < times.maghrib ? "Iftar in" : `Suhoor ends ${clockTime(new Date(times.fajr.getTime() + 24 * 3600_000))}`}
              </Text>
            </View>
            <Text style={s.ramadanCd}>
              {now < times.maghrib ? countdown((times.maghrib.getTime() - now.getTime()) / 1000) : "Iftar ✓"}
            </Text>
          </View>
        )}

        {/* Countdown + day arc */}
        <View style={s.glass}>
          <View style={s.nextRow}>
            <View>
              <Text style={s.nextLabel}>{nextName ? PRAYER_LABEL[nextName] : "Fajr"} in</Text>
              <Text style={s.countdown}>{times ? countdown(secsLeft) : "--:--"}</Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={s.nextAt}>{nextAt ? clockTime(nextAt) : "—"}</Text>
              <Text style={[s.focusNote, { color: blocked && !paused ? theme.colors.primary : theme.colors.gold }]}>
                {focusNote}
              </Text>
            </View>
          </View>
          <Svg width="100%" height={104} viewBox="0 0 350 104" style={{ marginTop: 4 }}>
            <Path d={ARC_PATH} fill="none" stroke="rgba(242,246,244,0.16)" strokeWidth={2} strokeDasharray="3 5" />
            <Line x1={10} y1={90} x2={340} y2={90} stroke="rgba(242,246,244,0.1)" />
            {DOTS.map((d) => {
              const done = !!logged[d.name];
              return (
                <G key={d.name}>
                  <SvgCircle
                    cx={d.x}
                    cy={d.y}
                    r={5}
                    fill={done ? theme.colors.primary : "none"}
                    stroke="rgba(242,246,244,0.5)"
                    strokeWidth={done ? 0 : 1.5}
                  />
                  <SvgText x={d.x} y={d.labelY} fontSize={10} fill="rgba(242,246,244,0.65)" textAnchor="middle">
                    {PRAYER_LABEL[d.name]}
                  </SvgText>
                </G>
              );
            })}
            {sun && (
              <>
                <SvgCircle cx={sun.x} cy={sun.y} r={11} fill="rgba(230,193,120,0.25)" />
                <SvgCircle cx={sun.x} cy={sun.y} r={6} fill={theme.colors.gold} />
              </>
            )}
          </Svg>
        </View>

        <Eyebrow style={{ marginTop: 6 }}>Today's prayers</Eyebrow>
        {!times && (
          <Text style={s.hint}>Allow location for accurate prayer times. They're never shared.</Text>
        )}
        <View style={{ gap: 8 }}>
          {times &&
            PRAYERS.map((p) => {
              const l = logged[p];
              const started = now >= times[p];
              const isNext = p === nextName;
              const st = rowState({ status: l?.status, verified: l?.verified, started, isNext, paused });
              const ring = !l && started && !paused ? s.rowLive : isNext ? s.rowNext : null;
              return (
                <Pressable
                  key={p}
                  onPress={() => mark(p)}
                  accessibilityRole="button"
                  accessibilityLabel={`${PRAYER_LABEL[p]} at ${clockTime(times[p])}. ${st.label || "Not started"}`}
                  style={({ pressed }) => [
                    s.row,
                    ring,
                    { opacity: !started && !isNext ? 0.7 : 1 },
                    pressed && { transform: [{ scale: 0.985 }] },
                  ]}
                >
                  <View
                    style={[
                      s.dot,
                      {
                        backgroundColor: l ? theme.colors.primary : "transparent",
                        borderColor: l
                          ? theme.colors.primary
                          : started
                            ? "rgba(242,246,244,0.6)"
                            : "rgba(242,246,244,0.2)",
                      },
                    ]}
                  >
                    {!!l && <Text style={s.check}>✓</Text>}
                  </View>
                  <Text style={s.rowName}>{PRAYER_LABEL[p]}</Text>
                  <Text style={s.rowTime}>{clockTime(times[p], false)}</Text>
                  <Text style={[s.rowState, { color: st.color }]}>{st.label}</Text>
                </Pressable>
              );
            })}
        </View>

        {/* Circle teaser */}
        <Pressable
          onPress={() => router.navigate("/circle")}
          accessibilityRole="button"
          style={s.circleCard}
        >
          <View style={{ flexDirection: "row" }}>
            {["#E6C178", "#8FB7E8", "#C9A0DC"].map((c, i) => (
              <View key={c} style={[s.face, { backgroundColor: c, marginLeft: i ? -8 : 0 }]} />
            ))}
          </View>
          <Text style={s.circleText}>
            {circleName ? (
              <>
                <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{circleName}</Text> · see who's prayed
              </>
            ) : (
              "Pray together. Start a Prayer Circle."
            )}
          </Text>
          <Text style={s.open}>Open ›</Text>
        </Pressable>
      </ScrollView>

      {toast && (
        <View style={s.toastWrap} pointerEvents="none">
          <Text style={s.toast}>{toast}</Text>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  content: { paddingHorizontal: 20, paddingTop: 56, paddingBottom: 120, gap: 12 },
  sky: { position: "absolute", left: 0, right: 0, top: 0, height: 560 },

  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  date: { fontSize: 13, fontWeight: "600", color: "rgba(242,246,244,0.8)" },
  hijri: { fontSize: 18, color: theme.colors.gold, lineHeight: 24, marginTop: 2 },
  avatar: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  avatarText: { fontWeight: "800", color: theme.colors.bg },

  pauseCard: {
    backgroundColor: "rgba(16,33,27,0.7)",
    borderWidth: 1,
    borderColor: "rgba(230,193,120,0.35)",
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  pauseText: { fontSize: 13, lineHeight: 18, color: "rgba(242,246,244,0.85)" },

  hero: { alignItems: "center" },
  score: {
    fontFamily: fonts.display,
    fontSize: 64,
    lineHeight: 68,
    color: theme.colors.text,
    marginTop: -8,
    fontVariant: ["tabular-nums"],
  },
  mood: {
    fontSize: 12,
    letterSpacing: 1.4,
    textTransform: "uppercase",
    color: "rgba(242,246,244,0.8)",
    marginTop: 4,
  },
  message: {
    fontSize: 14,
    color: "rgba(242,246,244,0.88)",
    textAlign: "center",
    maxWidth: 290,
    marginTop: 6,
  },
  pills: { flexDirection: "row", gap: 8, marginTop: 10 },

  ramadan: {
    backgroundColor: "#16203F",
    borderWidth: 1,
    borderColor: "rgba(230,193,120,0.3)",
    borderRadius: 24,
    padding: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  ramadanAr: { fontSize: 20, color: theme.colors.gold, lineHeight: 28 },
  ramadanLabel: { fontSize: 12, textTransform: "uppercase", letterSpacing: 1, color: "rgba(242,246,244,0.65)" },
  ramadanCd: { fontFamily: fonts.display, fontSize: 30, color: theme.colors.gold, fontVariant: ["tabular-nums"] },
  glass: {
    backgroundColor: "rgba(16,33,27,0.78)",
    borderWidth: 1,
    borderColor: "rgba(242,246,244,0.1)",
    borderRadius: 26,
    paddingTop: 16,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  nextRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
  nextLabel: {
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 1,
    color: "rgba(242,246,244,0.65)",
  },
  countdown: {
    fontFamily: fonts.display,
    fontSize: 34,
    lineHeight: 38,
    color: theme.colors.text,
    fontVariant: ["tabular-nums"],
  },
  nextAt: { fontWeight: "700", color: theme.colors.text },
  focusNote: { fontSize: 12, fontWeight: "600", marginTop: 2 },

  hint: { color: theme.colors.textDim, fontSize: 13 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: theme.colors.surface,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  rowLive: { borderWidth: 1.5, borderColor: "rgba(107,199,158,0.7)" },
  rowNext: { borderWidth: 1, borderColor: "rgba(242,246,244,0.14)" },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  check: { color: theme.colors.bg, fontSize: 12, fontWeight: "900" },
  rowName: { flex: 1, fontSize: 16, fontWeight: "600", color: theme.colors.text },
  rowTime: { color: "rgba(242,246,244,0.68)", fontSize: 15 },
  rowState: { width: 82, textAlign: "right", fontSize: 13, fontWeight: "700" },

  circleCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 4,
    backgroundColor: "rgba(16,33,27,0.64)",
    borderWidth: 1,
    borderColor: "rgba(242,246,244,0.1)",
    borderRadius: 22,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  face: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: theme.colors.bg },
  circleText: { flex: 1, fontSize: 13, lineHeight: 17, color: "rgba(242,246,244,0.82)" },
  open: { fontSize: 13, color: theme.colors.primary, fontWeight: "700" },

  toastWrap: { position: "absolute", left: 24, right: 24, bottom: 104, alignItems: "center" },
  toast: {
    backgroundColor: theme.colors.text,
    color: theme.colors.bg,
    fontWeight: "600",
    fontSize: 14,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 999,
    overflow: "hidden",
    textAlign: "center",
  },
});
