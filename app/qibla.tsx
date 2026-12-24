import { useEffect, useRef, useState } from "react";
import { useTopPad } from "@/lib/insets";
import { View, Text, Pressable, StyleSheet, Platform } from "react-native";
import * as Location from "expo-location";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import Svg, { G, Line, Rect, Circle, Text as SvgText } from "react-native-svg";
import { theme } from "@/lib/theme";
import { useTone } from "@/lib/tone";
import { fonts } from "@/lib/ui";
import { qiblaDirection } from "@/lib/prayerTimes";
import { distanceToKaabaKm, cardinal, guidance, formatCoords, norm } from "@/features/qibla/qibla";
import { ScreenSky } from "@/lib/KaabaSky";
import { GlassCard, GradientButton } from "@/lib/glass";
import { ArtClock, ArtIcon } from "@/features/tools/ArtTile";
import { placeAt } from "@/features/prayer/country";
import { allowWebCompass, watchWebCompass, webCompassNeedsTap } from "@/features/qibla/webCompass";
import { locationHelp } from "@/lib/notice";
import { whereAmI } from "@/lib/whereAmI";
import { BackButton } from "@/features/content/ContentHeader";

const DIAL = 300;
const C = DIAL / 2;
const TICKS = Array.from({ length: 60 }, (_, i) => i * 6);

type Fix = { lat: number; lng: number; city: string | null };

export default function Qibla() {
  const topPad = useTopPad(58);
  const tone = useTone();
  const [fix, setFix] = useState<Fix | null>(null);
  const [denied, setDenied] = useState(false);
  const [heading, setHeading] = useState<number | null>(null);
  const [noCompass, setNoCompass] = useState(false);
  const wasAligned = useRef(false);
  const gotHeading = useRef(false);
  const [tries, setTries] = useState(0);
  const [tapFirst, setTapFirst] = useState(() => Platform.OS === "web" && webCompassNeedsTap());

  useEffect(() => {
    let sub: { remove: () => void } | null = null;
    let alive = true;
    const turn = (v: number) => {
      gotHeading.current = true;
      setNoCompass(false);
      setHeading(v);
    };
    (async () => {
      const at = await whereAmI();
      if (!alive) return;
      setDenied(!at);
      if (!at) return tries > 0 && locationHelp();
      const { lat, lng } = at;
      setFix({ lat, lng, city: null });
      // Best-effort city name for the info card.
      placeAt(at)
        .then((g) => alive && g && setFix({ lat, lng, city: [g.city, g.region].filter(Boolean).join(", ") || null }))
        .catch(() => {});
      if (Platform.OS === "web") {
        sub = { remove: watchWebCompass(turn) };
        return;
      }
      try {
        sub = await Location.watchHeadingAsync((h) => {
          const v = h.trueHeading >= 0 ? h.trueHeading : h.magHeading;
          if (v >= 0) turn(v);
        });
      } catch {
        alive && setNoCompass(true);
      }
    })();
    // Simulators and some devices never report a heading.
    const t = setTimeout(() => {
      if (alive && !gotHeading.current) setNoCompass(true);
    }, 4000);
    return () => {
      alive = false;
      clearTimeout(t);
      sub?.remove();
    };
  }, [tries]);

  const bearing = fix ? norm(qiblaDirection(fix.lat, fix.lng)) : null;
  const g = bearing !== null && heading !== null ? guidance(bearing, heading) : null;
  const aligned = !!g?.aligned;

  // A gentle double tap of haptics on entering alignment.
  useEffect(() => {
    if (aligned && !wasAligned.current) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    wasAligned.current = aligned;
  }, [aligned]);

  const color = aligned ? theme.colors.primary : theme.colors.gold;
  const b = bearing !== null ? Math.round(bearing) : null;

  return (
    <View style={s.wrap}>
      <ScreenSky />
      <View style={[s.header, { paddingTop: topPad }]}>
        <BackButton />
        <ArtClock>
          <ArtIcon id="qibla" size={44} />
        </ArtClock>
        <View>
          <Text style={s.h1}>Qibla</Text>
          <Text style={s.headSub}>
            {b !== null ? `${b}° ${cardinal(b)}${fix?.city ? ` from ${fix.city.split(",")[0]}` : " from here"}` : denied ? "Location needed" : "Locating…"}
          </Text>
        </View>
      </View>

      <View style={s.center}>
        {denied ? (
          <View style={{ alignItems: "center", gap: 16 }}>
            <Text style={s.msg}>Allow location to find the Qibla from where you are. Your circle never sees it.</Text>
            <GradientButton label="Allow location" onPress={() => setTries((n) => n + 1)} style={{ minWidth: 220 }} />
          </View>
        ) : (
          <>
            <View style={[s.pointer, { borderTopColor: color }]} />
            <View style={s.dialBox}>
              <View
                style={[
                  s.dial,
                  { shadowColor: color, transform: [{ rotate: `${-(heading ?? 0)}deg` }] },
                ]}
                accessibilityRole="image"
                accessibilityLabel={g ? g.text : "Compass"}
              >
                <Svg width={DIAL} height={DIAL}>
                  <Circle cx={C} cy={C} r={C - 1} fill={tone.solid} fillOpacity={0.72} stroke="rgba(244,205,126,0.55)" strokeWidth={2} />
                  {TICKS.map((d) => (
                    <Line
                      key={d}
                      x1={C}
                      y1={10}
                      x2={C}
                      y2={d % 30 === 0 ? 24 : 18}
                      stroke="rgba(245,247,255,0.35)"
                      strokeWidth={d % 90 === 0 ? 2 : 1}
                      transform={`rotate(${d} ${C} ${C})`}
                    />
                  ))}
                  {[
                    ["N", 0, theme.colors.danger],
                    ["E", 90, "rgba(245,247,255,0.6)"],
                    ["S", 180, "rgba(245,247,255,0.6)"],
                    ["W", 270, "rgba(245,247,255,0.6)"],
                  ].map(([l, d, c]) => (
                    <SvgText
                      key={l as string}
                      x={C}
                      y={46}
                      fontSize={14}
                      fontWeight="700"
                      fill={c as string}
                      textAnchor="middle"
                      transform={`rotate(${d} ${C} ${C})`}
                    >
                      {l as string}
                    </SvgText>
                  ))}
                  {/* Eight-point star from the brand tile. */}
                  <G stroke="rgba(244,205,126,0.4)" fill="none">
                    <Rect x={C - 58} y={C - 58} width={116} height={116} />
                    <Rect x={C - 58} y={C - 58} width={116} height={116} transform={`rotate(45 ${C} ${C})`} />
                  </G>
                  {/* Qibla needle, fixed to the dial at the bearing. */}
                  {bearing !== null && (
                    <G transform={`rotate(${bearing} ${C} ${C})`}>
                      <Rect x={C - 3} y={34} width={6} height={C - 34} rx={3} fill={color} />
                      <Rect x={C - 11} y={14} width={22} height={22} rx={4} fill={theme.colors.bg} stroke={color} strokeWidth={2} />
                      <Rect x={C - 6} y={20} width={12} height={10} fill="#1A1A1A" stroke={theme.colors.gold} strokeWidth={1} />
                    </G>
                  )}
                </Svg>
              </View>
              <View style={[s.hub, { backgroundColor: tone.solid }]} pointerEvents="none">
                <Text style={s.hubDeg}>{heading !== null ? `${Math.round(norm(heading))}°` : "—"}</Text>
                <Text style={s.hubLabel}>heading</Text>
              </View>
            </View>

            <View
              style={[
                s.pill,
                {
                  backgroundColor: aligned ? "rgba(61,220,151,0.16)" : "rgba(244,205,126,0.1)",
                  borderColor: aligned ? "rgba(61,220,151,0.45)" : "rgba(244,205,126,0.35)",
                },
              ]}
              accessibilityLiveRegion="polite"
            >
              <Text style={[s.pillText, { color }]}>
                {g
                  ? g.text
                  : noCompass && b !== null
                    ? `No compass here · face ${b}° ${cardinal(b)} from north`
                    : "Hold your phone flat"}
              </Text>
            </View>
            {tapFirst && heading === null && (
              <GradientButton
                label="Use my compass"
                onPress={async () => {
                  setTapFirst(false);
                  if (!(await allowWebCompass())) setNoCompass(true);
                }}
                style={{ marginTop: 16, minWidth: 220 }}
              />
            )}
            {Platform.OS === "ios" && !aligned && heading !== null && (
              <Text style={s.tip}>Hold the phone flat, away from metal and magnets.</Text>
            )}
          </>
        )}
      </View>

      {fix && b !== null && (
        <GlassCard style={s.info}>
          <View style={{ flex: 1.3, gap: 2 }}>
            <Text style={s.infoTitle} numberOfLines={1}>
              {fix.city ?? "Your location"}
            </Text>
            <Text style={s.infoSmall}>{formatCoords(fix.lat, fix.lng)}</Text>
          </View>
          <View style={s.infoCol}>
            <Text style={s.infoSmall}>To Makkah</Text>
            <Text style={s.infoBig}>{Math.round(distanceToKaabaKm(fix.lat, fix.lng)).toLocaleString()} km</Text>
          </View>
          <View style={s.infoCol}>
            <Text style={s.infoSmall}>Qibla</Text>
            <Text style={[s.infoBig, { color: theme.colors.gold }]}>
              {b}° {cardinal(b)}
            </Text>
          </View>
        </GlassCard>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  header: { ...theme.column, paddingTop: 58, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", gap: 12 },
  h1: { fontFamily: fonts.display, fontSize: 26, color: theme.colors.text },
  headSub: { fontSize: 13, color: theme.colors.gold },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  msg: { color: theme.colors.textDim, fontSize: 15, textAlign: "center", paddingHorizontal: 40, lineHeight: 21 },
  pointer: {
    width: 0,
    height: 0,
    borderLeftWidth: 9,
    borderRightWidth: 9,
    borderTopWidth: 14,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    marginBottom: -10,
    zIndex: 2,
  },
  dial: {
    width: DIAL,
    height: DIAL,
    borderRadius: C,
    shadowOpacity: 0.35,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 0 },
  },
  dialBox: { alignItems: "center", justifyContent: "center" },
  hub: {
    position: "absolute",
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 1,
    borderColor: "rgba(245,247,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  hubDeg: { fontFamily: fonts.display, fontSize: 22, color: theme.colors.text },
  hubLabel: { fontSize: 11, color: "rgba(245,247,255,0.72)" },
  pill: { borderWidth: 1, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 18 },
  pillText: { fontWeight: "700" },
  tip: { fontSize: 12, color: "rgba(245,247,255,0.6)" },
  info: {
    width: "90%",
    maxWidth: 520,
    alignSelf: "center",
    marginBottom: 34,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  infoCol: { flex: 1, gap: 2, borderLeftWidth: 1, borderLeftColor: theme.colors.glassBorder, paddingLeft: 10 },
  infoTitle: { fontWeight: "700", fontSize: 14, color: theme.colors.text },
  infoSmall: { fontSize: 11, color: "rgba(245,247,255,0.6)" },
  infoBig: { fontFamily: fonts.display, fontSize: 16, color: theme.colors.text },
});
