import { useEffect, useState, useCallback, useRef } from "react";
import { useTopPad } from "@/lib/insets";
import { View, Text, StyleSheet, Alert, LayoutChangeEvent } from "react-native";
import Animated, {
  FadeInDown,
  FadeOutDown,
  ZoomIn,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  Extrapolation,
} from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import * as Location from "expo-location";
import { router, useFocusEffect } from "expo-router";
import Svg, { G, Path, Line, Circle as SvgCircle, Text as SvgText, Defs, LinearGradient as SvgLinear, RadialGradient, Stop } from "react-native-svg";
import { theme } from "@/lib/theme";
import { PRAYERS, PrayerName, currentPrayer } from "@/lib/prayerTimes";
import { prayerTimesWithFallback } from "@/lib/aladhan";
import { schedulePrayerNotifications } from "@/features/notifications/prayerNotifications";
import { getPrayerSettings, setPrayerSettings, toConfig, usePrayerSettings } from "@/features/prayer/prayerSettings";
import {
  PRAYER_LABEL,
  PRAYER_AR,
  MARKS,
  ARC_PATH,
  arcDots,
  arcPoint,
  sunT,
  countdown,
  countdownSpoken,
  clockTime,
  dayLabel,
  hijriLabel,
  rowState,
} from "@/lib/skin";
import { Eyebrow, Icon, IconName, fonts, useSvgId } from "@/lib/ui";
import { NightSky } from "@/lib/NightSky";
import { PlusBadge } from "@/features/plus/PlusBadge";
import { GlassCard } from "@/lib/glass";
import { Appear, Breathe, PressableScale, Pulse, haptic, useReduceMotion } from "@/lib/motion";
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
  const topPad = useTopPad(58);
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
  const [place, setPlace] = useState<string | null>(null);
  const [source, setSource] = useState<"device" | "aladhan">("device");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const settings = usePrayerSettings();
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
      const { latitude: lat, longitude: lng } = pos.coords;
      setCoords({ lat, lng });
      // City + country (on-device geocoder); the country picks the "automatic" method.
      Location.reverseGeocodeAsync({ latitude: lat, longitude: lng })
        .then(async ([g]) => {
          if (!g) return;
          setPlace([g.city ?? g.subregion ?? g.region, g.isoCountryCode].filter(Boolean).join(", "));
          const cur = await getPrayerSettings();
          const city = g.city ?? g.subregion ?? g.region ?? null;
          if (city && cur.city !== city) await setPrayerSettings({ city });
          if (g.isoCountryCode && cur.country !== g.isoCountryCode) {
            // New country (first run or travel): automatic rules change, so re-plan alerts.
            await setPrayerSettings({ country: g.isoCountryCode });
            schedulePrayerNotifications().catch(() => {});
          }
        })
        .catch(() => {});
      const r = await prayerTimesWithFallback(lat, lng, new Date(), toConfig(await getPrayerSettings()));
      if (r) {
        setTimes(r.times);
        setSource(r.source);
      }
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

  // Settings changed (method, Asr school, adjustments): recalculate.
  useEffect(() => {
    if (!settings || !coords) return;
    prayerTimesWithFallback(coords.lat, coords.lng, new Date(), toConfig(settings)).then((r) => {
      if (r) {
        setTimes(r.times);
        setSource(r.source);
      }
    });
  }, [settings, coords]);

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
    if (now < times[p]) {
      haptic("warning");
      return flash(`${PRAYER_LABEL[p]} begins at ${clockTime(times[p])}`);
    }
    haptic("success");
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

  const firstName = name.trim().split(/\s+/)[0] ?? "";
  const hijri = hijriLabel(now);
  const initial = (name.trim() || "Y")[0].toUpperCase();

  // Progress through the current window, for the bar under the countdown.
  let windowPct = 0;
  if (times && nextAt) {
    const curIdx = nextName ? PRAYERS.indexOf(nextName) - 1 : PRAYERS.length - 1;
    const start = curIdx >= 0 ? times[PRAYERS[curIdx]] : new Date(times.isha.getTime() - 24 * 3600_000);
    windowPct = Math.min(1, Math.max(0, (now.getTime() - start.getTime()) / Math.max(1, nextAt.getTime() - start.getTime())));
  }

  // Gentle parallax: the lantern drifts up and fades as you scroll.
  const y = useSharedValue(0);
  const still = useReduceMotion(); // Reduce Motion: fade only, no drifting.
  const onScroll = useAnimatedScrollHandler((e) => {
    y.value = e.contentOffset.y;
  });
  const heroStyle = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [0, 220], [1, 0.2], Extrapolation.CLAMP),
    transform: still
      ? []
      : [
          { translateY: interpolate(y.value, [-120, 0, 300], [-30, 0, 90], Extrapolation.CLAMP) },
          { scale: interpolate(y.value, [-120, 0], [1.08, 1], Extrapolation.CLAMP) },
        ],
  }));
  const skyStyle = useAnimatedStyle(() => ({
    transform: still ? [] : [{ translateY: interpolate(y.value, [0, 400], [0, -80], Extrapolation.CLAMP) }],
  }));

  const done = values.length;
  const tools: { icon: IconName; label: string; href: string; tint: string; plus?: boolean }[] = [
    { icon: "proof", label: "Proof", href: "/verify", tint: "#F4CD7E", plus: true },
    { icon: "beads", label: "Tasbih", href: "/tasbih", tint: "#3DDC97" },
    { icon: "compass", label: "Qibla", href: "/qibla", tint: "#A99BFF" },
    { icon: "book", label: "Qur'an", href: "/quran", tint: "#8EC5FF" },
  ];

  return (
    <View style={s.wrap}>
      <Animated.View style={[StyleSheet.absoluteFill, skyStyle]}>
        <NightSky mode={cur} skyline />
      </Animated.View>

      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[s.content, { paddingTop: topPad }]}
        showsVerticalScrollIndicator={false}
      >
        <Appear i={0}>
          <View style={s.header}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.date}>{dayLabel(now).toUpperCase()}</Text>
              <Text style={s.hello} numberOfLines={1}>
                Assalamu alaikum{firstName ? "," : ""}
                {firstName ? <Text style={{ color: theme.colors.gold }}> {firstName}</Text> : null}
              </Text>
              {!!hijri && <Text style={s.hijri}>{hijri}</Text>}
              {!!place && (
                <PressableScale
                  onPress={() => router.push("/prayer-settings")}
                  feedback="light"
                  scaleTo={0.97}
                  accessibilityRole="button"
                  accessibilityLabel={`${place}. Prayer time settings`}
                  style={s.placeRow}
                >
                  <Icon name="location" size={13} color="rgba(245,247,255,0.65)" strokeWidth={2} />
                  <Text style={s.place} numberOfLines={1}>
                    {place}
                    {source === "aladhan" ? " · times from AlAdhan" : ""}
                  </Text>
                </PressableScale>
              )}
            </View>
            <PressableScale
              onPress={() => router.navigate("/more")}
              accessibilityRole="button"
              accessibilityLabel="Profile and settings"
              style={[s.avatarRing, { borderColor: markColor }]}
            >
              <View style={[s.avatar, { backgroundColor: markColor }]}>
                <Text style={s.avatarText}>{initial}</Text>
              </View>
            </PressableScale>
          </View>
        </Appear>

        {paused && (
          <Appear i={1}>
            <GlassCard tint="rgba(244,205,126,0.1)" style={{ borderColor: "rgba(244,205,126,0.35)" }}>
              <Text style={s.pauseText}>
                <Text style={{ color: theme.colors.gold, fontWeight: "700" }}>Period Pause is on.</Text> Your streak is held and
                reminders are silent. No guilt.
              </Text>
            </GlassCard>
          </Appear>
        )}

        {/* Noor: the living lantern */}
        <Animated.View style={[s.hero, heroStyle]}>
          <Appear i={1} style={{ alignItems: "center" }}>
            <Breathe amount={0.035} period={4200}>
              <NoorLantern state={noor} size={132} />
            </Breathe>
            <CountUp value={noor.score} style={s.score} />
            <Text style={s.mood}>NOOR · {noor.mood.toUpperCase()}</Text>
            <Text style={s.message}>{noor.message}</Text>
            <View style={s.stats}>
              <View style={[s.stat, s.statGold]}>
                <Icon name="flame" size={15} color={theme.colors.gold} strokeWidth={2} />
                <Text style={[s.statText, { color: theme.colors.gold }]}>{streak}-day streak</Text>
              </View>
              <View style={s.stat}>
                <View style={s.miniDots}>
                  {PRAYERS.map((p) => (
                    <View key={p} style={[s.miniDot, logged[p] && { backgroundColor: theme.colors.primary }]} />
                  ))}
                </View>
                <Text style={s.statText}>{done} of 5 today</Text>
              </View>
            </View>
          </Appear>
        </Animated.View>

        {ramadan && times && (
          <Appear i={2}>
            <GlassCard tint="rgba(169,155,255,0.12)" style={s.ramadan}>
              <View style={{ gap: 2 }}>
                <Text style={s.ramadanAr}>رمضان كريم</Text>
                <Text style={s.ramadanLabel}>
                  {now < times.maghrib ? "Iftar in" : `Suhoor ends ${clockTime(new Date(times.fajr.getTime() + 24 * 3600_000))}`}
                </Text>
              </View>
              <Text style={s.ramadanCd}>
                {now < times.maghrib ? countdown((times.maghrib.getTime() - now.getTime()) / 1000) : "Iftar ✓"}
              </Text>
            </GlassCard>
          </Appear>
        )}

        {/* Next prayer */}
        <Appear i={2}>
          <GlassCard style={{ paddingBottom: 8 }}>
            <View style={s.nextRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.nextLabel}>NEXT · {nextName ? PRAYER_LABEL[nextName].toUpperCase() : "FAJR"}</Text>
                <Text
                  style={s.countdown}
                  accessibilityLabel={times ? `${countdownSpoken(secsLeft)} until ${PRAYER_LABEL[nextName ?? "fajr"]}` : "Loading prayer times"}
                >
                  {times
                    ? countdown(secsLeft)
                        .split(/(\d+)/)
                        .filter(Boolean)
                        .map((part, i) =>
                          /\d/.test(part) ? part : <Text key={i} style={s.countUnit}>{part}</Text>
                        )
                    : "--"}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end", gap: 6 }}>
                <Text style={s.nextAr}>{PRAYER_AR[nextName ?? "fajr"]}</Text>
                <Text style={s.nextAt}>{nextAt ? clockTime(nextAt) : "—"}</Text>
              </View>
            </View>
            <View style={s.track}>
              <LinearGradient
                colors={["#3DDC97", "#F4CD7E"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={[s.trackFill, { width: `${Math.round(windowPct * 100)}%` }]}
              />
            </View>
            <DayArc logged={logged} sun={sun} />
            <PressableScale
              onPress={() => router.navigate("/focus")}
              accessibilityRole="button"
              accessibilityLabel={`Salah Focus. ${focusNote}`}
              style={s.focusChip}
            >
              <Icon name="focus" size={14} color={blocked && !paused ? theme.colors.primary : theme.colors.gold} strokeWidth={2} />
              <Text style={[s.focusNote, { color: blocked && !paused ? theme.colors.primary : theme.colors.gold }]}>{focusNote}</Text>
              <Icon name="chevron" size={12} color="rgba(245,247,255,0.5)" strokeWidth={2} />
            </PressableScale>
          </GlassCard>
        </Appear>

        {/* Quick tools */}
        <Appear i={3}>
          <View style={s.tools}>
            {tools.map((t) => (
              <PressableScale
                key={t.label}
                onPress={() => router.push(t.href as any)}
                accessibilityRole="button"
                accessibilityLabel={t.label}
                outerStyle={{ flex: 1 }}
              >
                <GlassCard style={s.tool} padded={false} radius={22}>
                  <View style={[s.toolIcon, { backgroundColor: t.tint + "26", borderColor: t.tint + "55" }]}>
                    <Icon name={t.icon} size={21} color={t.tint} strokeWidth={1.9} />
                  </View>
                  <Text style={s.toolLabel}>{t.label}</Text>
                  {t.plus && <PlusBadge small style={{ position: "absolute", top: 8, right: 8 }} />}
                </GlassCard>
              </PressableScale>
            ))}
          </View>
        </Appear>

        <Appear i={4}>
          <Eyebrow style={{ marginTop: 8, marginBottom: 8 }}>Today's prayers</Eyebrow>
          {!times && (
            <GlassCard>
              <Text style={s.hint}>Allow location for accurate prayer times. They never leave your phone.</Text>
            </GlassCard>
          )}
          {times && (
            <GlassCard padded={false} style={{ paddingVertical: 4 }}>
              {PRAYERS.map((p, i) => {
                const l = logged[p];
                const started = now >= times[p];
                const isNext = p === nextName;
                const st = rowState({ status: l?.status, verified: l?.verified, started, isNext, paused });
                const live = !l && started && !paused;
                return (
                  <PressableScale
                    key={p}
                    onPress={() => mark(p)}
                    scaleTo={0.98}
                    feedback={null}
                    accessibilityRole="button"
                    accessibilityLabel={`${PRAYER_LABEL[p]} at ${clockTime(times[p])}. ${st.label || "Not started"}`}
                    style={[s.row, i > 0 && s.rowBorder, live && s.rowLive, !started && !isNext && { opacity: 0.6 }]}
                  >
                    <View
                      style={[
                        s.dot,
                        {
                          borderColor: l ? theme.colors.primary : live ? theme.colors.primary : "rgba(245,247,255,0.25)",
                        },
                      ]}
                    >
                      {l ? (
                        <Animated.View entering={ZoomIn.springify().damping(12)} style={[s.dotFill, l.verified && { backgroundColor: theme.colors.gold }]}>
                          <Text style={s.check}>✓</Text>
                        </Animated.View>
                      ) : live ? (
                        <Pulse from={0.2} period={1600}>
                          <View style={s.livePip} />
                        </Pulse>
                      ) : null}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.rowName}>{PRAYER_LABEL[p]}</Text>
                      <Text style={s.rowAr}>{PRAYER_AR[p]}</Text>
                    </View>
                    <Text style={s.rowTime}>{clockTime(times[p])}</Text>
                    {live ? (
                      <View style={s.logPill}>
                        <Text style={s.logPillText}>Log</Text>
                      </View>
                    ) : (
                      <Text style={[s.rowState, { color: st.color }]}>{st.label}</Text>
                    )}
                  </PressableScale>
                );
              })}
            </GlassCard>
          )}
        </Appear>

        {/* Circle teaser */}
        <Appear i={5}>
          <PressableScale onPress={() => router.navigate("/circle")} accessibilityRole="button" accessibilityLabel="Open Prayer Circle">
            <GlassCard style={s.circleCard} tint="rgba(61,220,151,0.06)">
              <View style={{ flexDirection: "row" }}>
                {["#F4CD7E", "#8EC5FF", "#C9A0DC"].map((c, i) => (
                  <View key={c} style={[s.face, { backgroundColor: c, marginLeft: i ? -10 : 0 }]} />
                ))}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.circleTitle}>{circleName ?? "Pray together"}</Text>
                <Text style={s.circleText}>{circleName ? "See who's prayed and cheer them on" : "Start a Prayer Circle with friends"}</Text>
              </View>
              <Icon name="chevron" size={16} color={theme.colors.primary} strokeWidth={2.2} />
            </GlassCard>
          </PressableScale>
        </Appear>
      </Animated.ScrollView>

      {toast && (
        <Animated.View entering={FadeInDown.springify().damping(16)} exiting={FadeOutDown.duration(200)} style={s.toastWrap} pointerEvents="none">
          <GlassCard radius={999} style={s.toast} tint="rgba(255,255,255,0.12)">
            <Text style={s.toastText}>{toast}</Text>
          </GlassCard>
        </Animated.View>
      )}
    </View>
  );
}

/** A number that counts up to its value whenever it changes. */
function CountUp({ value, style }: { value: number; style: any }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    const t0 = Date.now();
    let raf = 0;
    const step = () => {
      const k = Math.min(1, (Date.now() - t0) / 900);
      const e = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(start + (value - start) * e));
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <Text style={style}>{shown}</Text>;
}

/** The day arc with the five prayers and the sun, scaled to the card width. */
function DayArc({ logged, sun }: { logged: Logged; sun: { x: number; y: number } | null }) {
  const [w, setW] = useState(0);
  const arcId = useSvgId("arc");
  const sunId = useSvgId("sun");
  const k = w / 350;
  return (
    <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} style={{ height: w ? 108 * k : 108, marginTop: 6 }}>
      {!!w && (
        <>
          <Svg width={w} height={108 * k} viewBox="0 0 350 108">
            <Defs>
              <SvgLinear id={arcId} x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor="#A99BFF" stopOpacity={0.7} />
                <Stop offset="0.5" stopColor="#F4CD7E" stopOpacity={0.8} />
                <Stop offset="1" stopColor="#A99BFF" stopOpacity={0.7} />
              </SvgLinear>
            </Defs>
            <Path d={ARC_PATH} fill="none" stroke={`url(#${arcId})`} strokeWidth={1.6} strokeDasharray="2 6" strokeLinecap="round" />
            <Line x1={10} y1={90} x2={340} y2={90} stroke="rgba(245,247,255,0.1)" />
            {DOTS.map((d) => {
              const isDone = !!logged[d.name];
              return (
                <G key={d.name}>
                  {isDone && <SvgCircle cx={d.x} cy={d.y} r={9} fill="rgba(61,220,151,0.18)" />}
                  <SvgCircle
                    cx={d.x}
                    cy={d.y}
                    r={5}
                    fill={isDone ? theme.colors.primary : "#0B1030"}
                    stroke={isDone ? theme.colors.primary : "rgba(245,247,255,0.5)"}
                    strokeWidth={1.5}
                  />
                  <SvgText x={d.x} y={d.labelY} fontSize={11} fontWeight="600" fill="rgba(245,247,255,0.72)" textAnchor="middle">
                    {PRAYER_LABEL[d.name]}
                  </SvgText>
                </G>
              );
            })}
          </Svg>
          {sun && (
            <View pointerEvents="none" style={{ position: "absolute", left: sun.x * k - 22, top: sun.y * k - 22, width: 44, height: 44 }}>
              <Pulse from={0.4} period={2400} style={StyleSheet.absoluteFill}>
                <Svg width={44} height={44}>
                  <Defs>
                    <SvgRadial id={sunId} />
                  </Defs>
                  <SvgCircle cx={22} cy={22} r={22} fill={`url(#${sunId})`} />
                </Svg>
              </Pulse>
              <View style={s.sunCore} />
            </View>
          )}
        </>
      )}
    </View>
  );
}

function SvgRadial({ id }: { id: string }) {
  return (
    <RadialGradient id={id} cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#FFE3A3" stopOpacity={0.9} />
      <Stop offset="0.45" stopColor="#F4CD7E" stopOpacity={0.35} />
      <Stop offset="1" stopColor="#F4CD7E" stopOpacity={0} />
    </RadialGradient>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  content: { paddingHorizontal: 18, paddingTop: 58, paddingBottom: 130, gap: 12 },

  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  date: { fontSize: 11.5, fontWeight: "700", letterSpacing: 1.4, color: "rgba(245,247,255,0.6)" },
  hello: { fontFamily: fonts.display, fontSize: 26, lineHeight: 32, color: theme.colors.text },
  placeRow: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", marginTop: 2 },
  place: { fontSize: 12.5, color: "rgba(245,247,255,0.65)", fontWeight: "600" },
  hijri: { fontSize: 15, color: "rgba(244,205,126,0.85)", lineHeight: 22, textAlign: "left", alignSelf: "flex-start" },
  avatarRing: { width: 48, height: 48, borderRadius: 24, borderWidth: 1.5, padding: 3 },
  avatar: { flex: 1, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  avatarText: { fontWeight: "800", color: theme.colors.bg, fontSize: 16 },

  pauseText: { fontSize: 13, lineHeight: 19, color: "rgba(245,247,255,0.85)" },

  hero: { alignItems: "center", paddingTop: 0, paddingBottom: 4 },
  score: {
    fontFamily: fonts.display,
    fontSize: 60,
    lineHeight: 64,
    color: theme.colors.text,
    marginTop: -10,
    fontVariant: ["tabular-nums"],
    textShadowColor: "rgba(244,205,126,0.45)",
    textShadowRadius: 24,
  },
  mood: { fontSize: 11.5, letterSpacing: 2, fontWeight: "700", color: "rgba(245,247,255,0.7)", marginTop: 2 },
  message: { fontSize: 14.5, lineHeight: 20, color: "rgba(245,247,255,0.85)", textAlign: "center", maxWidth: 300, marginTop: 6 },
  stats: { flexDirection: "row", gap: 8, marginTop: 12 },
  stat: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.07)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  statGold: { backgroundColor: "rgba(244,205,126,0.1)", borderColor: "rgba(244,205,126,0.35)" },
  statText: { fontSize: 13, fontWeight: "700", color: theme.colors.text },
  miniDots: { flexDirection: "row", gap: 3 },
  miniDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "rgba(245,247,255,0.22)" },

  ramadan: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderColor: "rgba(169,155,255,0.35)" },
  ramadanAr: { fontSize: 20, color: theme.colors.gold, lineHeight: 28 },
  ramadanLabel: { fontSize: 11.5, fontWeight: "700", letterSpacing: 1.2, textTransform: "uppercase", color: "rgba(245,247,255,0.65)" },
  ramadanCd: { fontFamily: fonts.display, fontSize: 30, color: theme.colors.gold, fontVariant: ["tabular-nums"] },

  nextRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
  nextLabel: { fontSize: 11.5, fontWeight: "700", letterSpacing: 1.6, color: "rgba(245,247,255,0.6)" },
  countUnit: { fontSize: 24, color: "rgba(245,247,255,0.6)" },
  countdown: { fontFamily: fonts.display, fontSize: 44, lineHeight: 50, color: theme.colors.text, fontVariant: ["tabular-nums"] },
  nextAr: { fontSize: 15, color: "rgba(244,205,126,0.9)" },
  nextAt: { fontWeight: "700", color: theme.colors.text, fontSize: 15 },
  track: { height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.08)", marginTop: 12, overflow: "hidden" },
  trackFill: { height: 4, borderRadius: 2 },
  sunCore: {
    position: "absolute",
    left: 15,
    top: 15,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: "#FFE7B0",
    shadowColor: "#F4CD7E",
    shadowOpacity: 1,
    shadowRadius: 10,
  },
  focusChip: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginTop: 2,
    marginBottom: 6,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  focusNote: { fontSize: 12.5, fontWeight: "700" },

  tools: { flexDirection: "row", gap: 10 },
  tool: { alignItems: "center", paddingVertical: 14, gap: 8 },
  toolIcon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", borderWidth: 1 },
  toolLabel: { fontSize: 12.5, fontWeight: "700", color: theme.colors.text },

  hint: { color: theme.colors.textDim, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13, paddingHorizontal: 16 },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(255,255,255,0.1)" },
  rowLive: { backgroundColor: "rgba(61,220,151,0.08)" },
  dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  dotFill: { width: 26, height: 26, borderRadius: 13, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center" },
  livePip: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.colors.primary },
  check: { color: theme.colors.bg, fontSize: 13, fontWeight: "900" },
  rowName: { fontSize: 16, fontWeight: "700", color: theme.colors.text },
  rowAr: { fontSize: 11.5, color: "rgba(245,247,255,0.6)", marginTop: 1, textAlign: "left", alignSelf: "flex-start" },
  rowTime: { color: "rgba(245,247,255,0.75)", fontSize: 14.5, fontVariant: ["tabular-nums"] },
  rowState: { width: 70, textAlign: "right", fontSize: 12.5, fontWeight: "700" },
  logPill: { width: 70, alignItems: "center", paddingVertical: 6, borderRadius: 999, backgroundColor: theme.colors.primary },
  logPillText: { color: theme.colors.bg, fontWeight: "800", fontSize: 13 },

  circleCard: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14 },
  face: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: "#10173A" },
  circleTitle: { fontSize: 15, fontWeight: "700", color: theme.colors.text },
  circleText: { fontSize: 12.5, color: "rgba(245,247,255,0.65)", marginTop: 1 },

  toastWrap: { position: "absolute", left: 24, right: 24, bottom: 120, alignItems: "center" },
  toast: { paddingVertical: 12, paddingHorizontal: 18 },
  toastText: { color: theme.colors.text, fontWeight: "600", fontSize: 14, textAlign: "center" },
});
