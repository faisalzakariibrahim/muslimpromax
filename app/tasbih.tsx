import { leave } from "@/lib/leave";
import { useTopPad } from "@/lib/insets";
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Animated,
  Easing,
  Image,
  ImageSourcePropType,
  PanResponder,
  Modal,
  ScrollView,
  TextInput,
  AccessibilityActionEvent,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { theme } from "@/lib/theme";
import { useTone } from "@/lib/tone";
import { AccentText, fonts } from "@/lib/ui";
import {
  DHIKR,
  Dhikr,
  customDhikr,
  CUSTOM_TARGETS,
  CUSTOM_MAX_LEN,
  BEAD_SIZE,
  GAP_TOP,
  GAP_BOTTOM,
  beadItems,
  layoutBeads,
  dragOffsets,
  settleStrand,
  strandX,
  strandTilt,
  beadPicture,
  releaseAction,
  phaseFor,
  MATERIALS,
  MATERIAL_IDS,
  MaterialId,
  Material,
  addToTotal,
  loadTotals,
  loadMaterial,
  saveMaterial,
} from "@/features/content/tasbih";
import { ART, SPRITE } from "@/features/content/tasbihArt";
import {
  feedback,
  preloadSounds,
  releaseSounds,
  loadFeedbackPrefs,
  saveFeedbackPrefs,
  type FeedbackPrefs,
} from "@/features/content/tasbihFeedback";
import { ScreenSky } from "@/lib/KaabaSky";
import { BackButton } from "@/features/content/ContentHeader";

const AREA_H = 440;
const FADE = 62;

/** The imam that hangs at the end of the strand, below every counted bead. */
const BASE = -1;
/** How far a piece can be from its resting place while it moves, sampled along the curve. */
const STEPS = [-240, -180, -120, -60, 0, 60, 120, 180, 240];
const SPRING = { toValue: 0, stiffness: 320, damping: 21, mass: 1, restDisplacementThreshold: 0.05, restSpeedThreshold: 1, useNativeDriver: false };

type PieceProps = {
  src: ImageSourcePropType;
  sprite: readonly [number, number, number, number];
  /** Height of the piece's centre when at rest. */
  y: number;
  /** How far from an edge its centre is when it has faded out. */
  half?: number;
  by: Animated.Value;
  margin: number;
  /** How long the fade towards the bottom edge is. */
  fade?: number;
  /** Hangs straight down and swings, instead of following the cord. */
  swing?: Animated.Value;
};

/** One picture on the cord: it follows the curve as it slides, and fades at both ends. */
const Piece = memo(function Piece({ src, sprite, y, half = 0, by, margin, fade = FADE, swing }: PieceProps) {
  const [w, h, cx, cy] = sprite;
  const lo = half - margin - y;
  const hi = AREA_H + margin - half - y;
  const along = { inputRange: STEPS, extrapolate: "clamp" as const };
  return (
    <Animated.View
      style={{
        position: "absolute",
        left: "50%",
        marginLeft: -cx,
        top: y - cy,
        width: w,
        height: h,
        transformOrigin: `${cx}px ${cy}px`,
        opacity: by.interpolate({ inputRange: [lo, lo + FADE, hi - fade, hi], outputRange: [0, 1, 1, 0], extrapolate: "clamp" }),
        transform: [
          { translateX: by.interpolate({ ...along, outputRange: STEPS.map((d) => strandX(y + d)) }) },
          { translateY: by },
          {
            rotate: swing
              ? swing.interpolate({ inputRange: [-90, 90], outputRange: ["-90deg", "90deg"] })
              : by.interpolate({ ...along, outputRange: STEPS.map((d) => `${strandTilt(y + d)}deg`) }),
          },
        ],
      }}
    >
      <Image source={src} style={{ width: w, height: h }} fadeDuration={0} />
    </Animated.View>
  );
});

/**
 * The twisted cord, in the gap and above the last piece. It isn't drawn behind
 * the waiting beads, where it would show through them as they fade.
 */
const Cord = memo(function Cord({ src, margin, end }: { src: ImageSourcePropType; margin: number; end: number }) {
  const [w, h, cx, cy] = SPRITE.cord;
  const tiles = [];
  for (let y = GAP_BOTTOM + 30; y > -margin - h / 2; y -= h) {
    if (y < GAP_TOP - 60 && y > end) continue;
    tiles.push(
      <Image
        key={y}
        source={src}
        fadeDuration={0}
        style={{
          position: "absolute",
          left: "50%",
          marginLeft: strandX(y) - cx,
          top: y - cy,
          width: w,
          height: h + 0.5,
          opacity: Math.max(0, Math.min(1, (y + margin) / FADE)),
          transform: [{ rotate: `${strandTilt(y)}deg` }],
        }}
      />
    );
  }
  return <>{tiles}</>;
});

export default function Tasbih() {
  const topPad = useTopPad(58);
  const tone = useTone();
  const [dhikr, setDhikr] = useState<Dhikr>(DHIKR[0]);
  const [count, setCount] = useState(0);
  const [round, setRound] = useState(0);
  const [beyond, setBeyond] = useState(false);
  const [done, setDone] = useState(false);
  const [counted, setCounted] = useState(false);
  const [totals, setTotals] = useState<Record<string, number>>({});
  const [matId, setMatId] = useState<MaterialId>("olive");
  const [fb, setFb] = useState<FeedbackPrefs>({ sound: true, haptics: true });
  const [areaH, setAreaH] = useState(AREA_H);
  const still = useReducedMotion();
  /** Extra room above/below the 440pt frame on taller screens; beads fill it too. */
  const margin = Math.max(0, (areaH - AREA_H) / 2);
  const [picker, setPicker] = useState(false);
  const [customText, setCustomText] = useState("");
  const [customTarget, setCustomTarget] = useState(33);

  const m: Material = MATERIALS[matId];
  const art = ART[matId];
  const items = useMemo(() => beadItems(dhikr.target), [dhikr.target]);
  const geo = useMemo(() => layoutBeads(items, count), [items, count]);

  /** The whole strand's little jump when a bead taps the next one. */
  const jolt = useRef(new Animated.Value(0)).current;
  /** The tassel's swing, in degrees. */
  const swing = useRef(new Animated.Value(0)).current;

  // Per-bead animated offsets, keyed by item index (BASE is the hanging imam).
  const offsets = useRef(new Map<number, Animated.Value>()).current;
  const off = (k: number) => {
    let v = offsets.get(k);
    if (!v) offsets.set(k, (v = new Animated.Value(0)));
    return v;
  };
  const valueOf = (k: number) => {
    let x = 0;
    offsets.get(k)?.stopAnimation((n) => (x = n));
    return x;
  };
  const inView = (y: number) => y > -margin - 120 && y < AREA_H + margin + 120;
  /** What the next layout should animate from: positions just before a count or undo, or a fresh strand. */
  const settleFrom = useRef<{ at: Map<number, number>; dir: 1 | -1 } | "fresh" | null>(null);
  const roundTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    loadTotals().then(setTotals);
    loadMaterial().then(setMatId);
    loadFeedbackPrefs().then(setFb);
    return () => {
      clearTimeout(roundTimer.current);
      releaseSounds();
    };
  }, []);

  // Load the bead click for the chosen material so the first tap is heard.
  useEffect(() => {
    if (fb.sound) preloadSounds(matId);
  }, [matId, fb.sound]);

  const toggleFb = (key: keyof FeedbackPrefs) => {
    const next = { ...fb, [key]: !fb[key] };
    setFb(next);
    saveFeedbackPrefs(next);
    if (next[key]) feedback("bead", matId, { sound: key === "sound", haptics: key === "haptics" }); // instant sample
  };

  useLayoutEffect(() => {
    const from = settleFrom.current;
    settleFrom.current = null;
    offsets.forEach((v) => v.setValue(0));
    if (!from) return;
    if (from === "fresh") {
      // A new round: the beads slide in from above.
      if (still) return;
      const fresh = [...geo.tops.keys()].filter((k) => inView(geo.tops[k]));
      fresh.forEach((k) => off(k).setValue(-180));
      Animated.parallel(
        fresh.map((k) => Animated.timing(off(k), { toValue: 0, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: false }))
      ).start();
      return;
    }
    const start = new Map([...from.at].map(([k, y]) => [k, y - (k === BASE ? geo.base : geo.tops[k])]));
    start.forEach((d, k) => off(k).setValue(d));
    if (still) {
      Animated.parallel([...start.keys()].map((k) => Animated.timing(off(k), { toValue: 0, duration: 120, useNativeDriver: false }))).start();
      return;
    }
    const { meet, ms } = settleStrand(start, geo.split, from.dir);
    Animated.parallel(
      [...start].map(([k, d]) =>
        Animated.sequence([
          d === meet.get(k)
            ? Animated.delay(ms)
            : Animated.timing(off(k), {
                toValue: meet.get(k)!,
                duration: ms,
                easing: from.dir === 1 ? Easing.in(Easing.quad) : Easing.out(Easing.quad),
                useNativeDriver: false,
              }),
          Animated.spring(off(k), SPRING),
        ])
      )
    ).start();
    Animated.delay(ms).start(() => {
      // Stop first: a spring that is still settling would pass on its own speed instead of this push.
      jolt.stopAnimation();
      swing.stopAnimation();
      Animated.spring(jolt, { ...SPRING, stiffness: 420, damping: 13, velocity: from.dir * 85 }).start();
      Animated.spring(swing, { ...SPRING, stiffness: 34, damping: 2.6, velocity: count % 2 ? 26 : -26 }).start();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo]);

  const snapshot = (dir: 1 | -1) => {
    const at = new Map([[BASE, geo.base + valueOf(BASE)]]);
    geo.tops.forEach((t, k) => {
      if (inView(t)) at.set(k, t + valueOf(k));
    });
    settleFrom.current = { at, dir };
  };

  const bump = (delta: number) => {
    const id = dhikr.id;
    setTotals((t) => ({ ...t, [id]: Math.max(0, (t[id] ?? 0) + delta) }));
    addToTotal(id, delta).catch(() => {});
  };

  const doCount = () => {
    if (done) return;
    const c = count + 1;
    bump(1);
    setCounted(true);
    if (c >= dhikr.target) {
      feedback("done", matId, fb);
      snapshot(1);
      setCount(c);
      if (dhikr.mode === "open" || beyond) {
        clearTimeout(roundTimer.current);
        roundTimer.current = setTimeout(() => {
          settleFrom.current = "fresh";
          setCount(0);
          setRound((r) => r + 1);
        }, 500);
      } else {
        setDone(true);
      }
      return;
    }
    const marker = c % 33 === 0 && dhikr.target - c > 1;
    feedback(marker ? "marker" : "bead", matId, fb);
    snapshot(1);
    setCount(c);
  };

  const doUndo = () => {
    if (!count) return;
    feedback("undo", matId, fb);
    bump(-1);
    snapshot(-1);
    setDone(false);
    setCount(count - 1);
  };

  const restart = (d: Dhikr = dhikr) => {
    clearTimeout(roundTimer.current);
    if (count) settleFrom.current = "fresh";
    setDhikr(d);
    setCount(0);
    setRound(0);
    setBeyond(false);
    setDone(false);
    setPicker(false);
  };

  // Latest handlers for the long-lived PanResponder.
  const live = useRef({ geo, done, doCount, doUndo });
  live.current = { geo, done, doCount, doUndo };
  const drag = useRef({ t: 0, dy: 0 });

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !live.current.done,
        onMoveShouldSetPanResponder: () => !live.current.done,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          drag.current = { t: Date.now(), dy: 0 };
        },
        onPanResponderMove: (_, gs) => {
          const g = live.current.geo;
          const canDown = g.split < g.tops.length;
          const canUp = g.split > 0;
          const dy = gs.dy > 0 ? (canDown ? Math.min(gs.dy, g.down) : 0) : canUp ? Math.max(gs.dy, -g.up) : 0;
          drag.current.dy = dy;
          const at = dragOffsets(g, dy);
          offsets.forEach((v, k) => v.setValue(at(k)));
        },
        onPanResponderRelease: (_, gs) => {
          const { geo: g, doCount: count1, doUndo: undo1 } = live.current;
          const { dy, t } = drag.current;
          const ms = Date.now() - t;
          // A tap (no real movement) counts too.
          const action = Math.abs(gs.dy) < 6 && Math.abs(gs.dx) < 6 ? "count" : releaseAction(dy, ms, g);
          if (action === "count") count1();
          else if (action === "undo") undo1();
          else
            Animated.parallel([...offsets.values()].map((v) => Animated.spring(v, SPRING))).start();
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const onA11y = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === "increment") doCount();
    if (e.nativeEvent.actionName === "decrement") doUndo();
  };

  const pickMaterial = (id: MaterialId) => {
    setMatId(id);
    saveMaterial(id);
  };

  // Labels
  const ph = phaseFor(dhikr, count);
  const big = ph ? ph.inPhase : count;
  const of = ph ? ph.phase.n : dhikr.target;
  const phaseLabel = ph ? `${ph.index + 1} of 3` : dhikr.mode === "open" || beyond ? `Round ${round + 1}` : "Today";
  const sub = ph
    ? `${count} of 100 in this set`
    : dhikr.mode === "open"
      ? `${(round * dhikr.target + count).toLocaleString()} this sitting`
      : beyond
        ? "Beyond your target"
        : `Target ${dhikr.target}`;
  const isSet = dhikr.mode === "set";

  return (
    <View style={s.wrap}>
      <ScreenSky />
      <View style={[s.header, { paddingTop: topPad }]}>
        <BackButton />
        <View style={{ flex: 1 }}>
          <Text style={s.h1}>Tasbih</Text>
          <Text style={s.headSub}>
            {m.label} · {dhikr.target - 1} beads + imam
          </Text>
        </View>
        <View style={s.mats}>
          {MATERIAL_IDS.map((id) => (
            <Pressable
              key={id}
              onPress={() => pickMaterial(id)}
              accessibilityRole="radio"
              accessibilityLabel={MATERIALS[id].label}
              accessibilityState={{ selected: id === matId }}
              hitSlop={4}
              style={[s.matRing, id === matId && { borderColor: theme.colors.gold }]}
            >
              <View style={s.matDot}>
                <Image source={ART[id].bead[1]} style={s.matBead} fadeDuration={0} />
              </View>
            </Pressable>
          ))}
        </View>
      </View>

      <Pressable style={s.card} onPress={() => setPicker(true)} accessibilityRole="button" accessibilityHint="Choose a dhikr">
        <Text style={[s.ar, { color: m.accent }]}>{ph ? ph.phase.ar : dhikr.ar}</Text>
        {!!(ph ? ph.phase.tr : dhikr.tr) && <Text style={s.tr}>{ph ? ph.phase.tr : dhikr.tr}</Text>}
        <Text style={s.meaning}>{ph ? ph.phase.m : dhikr.meaning}</Text>
        <View style={s.cardMeta}>
          {!!dhikr.ref && (
            <View style={[s.ref, { backgroundColor: m.accent }]}>
              <Text style={s.refText}>{dhikr.ref}</Text>
            </View>
          )}
          <Text style={s.rule}>{dhikr.rule}</Text>
          <AccentText style={s.change}>· Change</AccentText>
        </View>
      </Pressable>

      <View
        style={s.area}
        {...pan.panHandlers}
        accessible={!done}
        accessibilityRole="adjustable"
        accessibilityLabel={`${ph ? ph.phase.tr : dhikr.label} counter`}
        accessibilityValue={{ text: `${big} of ${of}` }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={onA11y}
        onLayout={(e) => setAreaH(e.nativeEvent.layout.height)}
      >
        {/* The bead string is laid out in a fixed 440pt frame, centred in
            whatever height the screen leaves, so small phones keep the footer. */}
        <View style={[s.frame, { top: (areaH - AREA_H) / 2 }]} pointerEvents="box-none">
        <Animated.View
          testID="strand"
          style={[StyleSheet.absoluteFill, { transform: [{ translateY: jolt }, { translateX: Animated.multiply(jolt, 0.3) }] }]}
          pointerEvents="none"
        >
          <Cord src={art.cord} margin={margin} end={geo.split < items.length ? geo.tops[items.length - 1] : GAP_BOTTOM} />
          {inView(geo.base) && (
            <>
              <Piece src={art.tassel} sprite={SPRITE.tassel} y={geo.base + BEAD_SIZE.imam[1] - 3} by={off(BASE)} margin={margin} fade={112} swing={swing} />
              <Piece src={art.imam} sprite={SPRITE.imam} y={geo.base + BEAD_SIZE.imam[1] / 2} half={BEAD_SIZE.bead[1] / 2} by={off(BASE)} margin={margin} />
            </>
          )}
          {items.map((it, k) => {
            if (!inView(geo.tops[k])) return null;
            const half = BEAD_SIZE[it.k][1] / 2;
            return (
              <Piece
                key={k}
                src={it.k === "bead" ? art.bead[beadPicture(it.n!)] : art[it.k]}
                sprite={SPRITE[it.k]}
                y={geo.tops[k] + half}
                half={BEAD_SIZE.bead[1] / 2}
                by={off(k)}
                margin={margin}
              />
            );
          })}
        </Animated.View>

        <View style={s.countBox} pointerEvents="none">
          <Text style={s.big}>{big}</Text>
          <Text style={s.of}>of {of}</Text>
        </View>
        <View style={s.phaseBox} pointerEvents="none">
          <Text style={[s.phase, { color: m.accent }]}>{phaseLabel}</Text>
          <Text style={s.phaseSub}>{sub}</Text>
        </View>
        {!counted && (
          <Text style={s.hint}>
            Swipe down or tap to count · push back up slowly to undo
          </Text>
        )}

        {done && (
          <View style={[s.done, { backgroundColor: tone.solid }]}>
            <Text style={s.doneAr}>ما شاء الله</Text>
            <Text style={s.doneTitle}>{isSet ? "Tasbih complete" : `${dhikr.target} done`}</Text>
            <Text style={s.doneSub}>
              {isSet
                ? "SubhanAllah, Alhamdulillah, Allahu Akbar. May Allah accept it."
                : "Your target is reached. Keep going if your heart is in it."}
            </Text>
            <View style={s.doneRow}>
              <Pressable
                style={[s.doneBtn, { backgroundColor: theme.colors.surface2 }]}
                onPress={() => (isSet ? leave() : restart())}
                accessibilityRole="button"
              >
                <Text style={s.doneBtnText}>{isSet ? "Close" : "Start over"}</Text>
              </Pressable>
              <Pressable
                style={[s.doneBtn, { backgroundColor: tone.accent }]}
                onPress={() => {
                  if (isSet) return restart();
                  setDone(false);
                  setBeyond(true);
                  settleFrom.current = "fresh";
                  setCount(0);
                  setRound((r) => r + 1);
                }}
                accessibilityRole="button"
              >
                <Text style={[s.doneBtnText, { color: theme.colors.bg }]}>{isSet ? "Start again" : "Keep going"}</Text>
              </Pressable>
            </View>
          </View>
        )}
        </View>
      </View>

      <View style={s.footer}>
        <Pressable style={[s.chip, !count && { opacity: 0.45 }]} onPress={doUndo} disabled={!count} accessibilityRole="button">
          <Text style={s.chipText}>↺ Undo</Text>
        </Pressable>
        <Pressable style={s.chip} onPress={() => restart()} accessibilityRole="button">
          <Text style={s.chipText}>Reset</Text>
        </Pressable>
        <Pressable
          style={[s.chip, s.iconChip, !fb.sound && { opacity: 0.5 }]}
          onPress={() => toggleFb("sound")}
          accessibilityRole="switch"
          accessibilityState={{ checked: fb.sound }}
          accessibilityLabel={fb.sound ? "Bead sound on" : "Bead sound off"}
        >
          <Text style={[s.chipText, !fb.sound && s.chipOff]}>♪</Text>
        </Pressable>
        <Pressable
          style={[s.chip, s.iconChip, !fb.haptics && { opacity: 0.5 }]}
          onPress={() => toggleFb("haptics")}
          accessibilityRole="switch"
          accessibilityState={{ checked: fb.haptics }}
          accessibilityLabel={fb.haptics ? "Vibration on" : "Vibration off"}
        >
          <Text style={[s.chipText, !fb.haptics && s.chipOff]}>〰</Text>
        </Pressable>
        <Text style={s.lifetime}>
          Lifetime{"\n"}
          <Text style={s.lifetimeNum}>{(totals[dhikr.id] ?? 0).toLocaleString()}</Text>
        </Text>
      </View>

      <Modal visible={picker} transparent animationType="slide" onRequestClose={() => setPicker(false)}>
        <Pressable style={s.scrim} onPress={() => setPicker(false)} accessibilityLabel="Close" />
        <View style={[s.sheet, { backgroundColor: tone.solid, borderColor: tone.edge }]}>
          <View style={s.grabber} />
          <Text style={s.sheetTitle}>Choose a dhikr</Text>
          <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
            {DHIKR.map((d) => {
              const on = d.id === dhikr.id;
              return (
                <Pressable
                  key={d.id}
                  onPress={() => restart(d)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  style={[s.option, on && { backgroundColor: theme.colors.surface2, borderColor: tone.accent }]}
                >
                  <View style={s.optionTop}>
                    <Text style={s.optionTitle}>{d.label}</Text>
                    <Text style={s.optionAr}>{d.arShort ?? d.ar}</Text>
                  </View>
                  <Text style={s.optionRule}>
                    {d.rule} · {d.ref}
                  </Text>
                </Pressable>
              );
            })}
            <View style={[s.custom, dhikr.id === "custom" && { borderColor: tone.accent }]}>
              <Text style={s.optionTitle}>Your own dhikr</Text>
              <TextInput
                value={customText}
                onChangeText={(t) => setCustomText(t.slice(0, CUSTOM_MAX_LEN))}
                placeholder="Type a dhikr or du'a"
                placeholderTextColor={theme.colors.textFaint}
                style={s.input}
                maxLength={CUSTOM_MAX_LEN}
              />
              <View style={s.targets}>
                <Text style={s.targetLabel}>Target</Text>
                {CUSTOM_TARGETS.map((n) => (
                  <Pressable
                    key={n}
                    onPress={() => setCustomTarget(n)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: n === customTarget }}
                    style={[s.target, n === customTarget && { backgroundColor: tone.accent }]}
                  >
                    <Text style={[s.targetText, n === customTarget && { color: theme.colors.bg }]}>{n}</Text>
                  </Pressable>
                ))}
              </View>
              <Pressable
                style={[s.countThis, { backgroundColor: tone.accent }]}
                onPress={() => restart(customDhikr(customText, customTarget))}
                accessibilityRole="button"
              >
                <Text style={s.countThisText}>Count this</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  header: { ...theme.column, paddingTop: 58, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", gap: 12 },
  h1: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30, color: theme.colors.text },
  headSub: { fontSize: 13, color: theme.colors.gold },
  mats: { flexDirection: "row", gap: 4 },
  matRing: { padding: 2, borderRadius: 15, borderWidth: 2, borderColor: "transparent" },
  matDot: { width: 22, height: 22, borderRadius: 11, overflow: "hidden" },
  // The bead inside its picture is 48 of 68 points wide; crop to it.
  matBead: { position: "absolute", width: 31, height: 35, left: -4.5, top: -4.5 },

  card: {
    marginTop: 14,
    width: "90%",
    maxWidth: 720,
    alignSelf: "center",
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: theme.colors.surface2,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    alignItems: "center",
    gap: 4,
  },
  ar: { fontSize: 30, lineHeight: 42, writingDirection: "rtl", textAlign: "center" },
  tr: { fontSize: 14, fontWeight: "600", color: theme.colors.text, textAlign: "center" },
  meaning: { fontSize: 13, color: "rgba(245,247,255,0.68)", textAlign: "center" },
  cardMeta: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: 6, marginTop: 4 },
  ref: { borderRadius: 999, paddingVertical: 3, paddingHorizontal: 8 },
  refText: { fontSize: 11, fontWeight: "700", color: theme.colors.bg },
  rule: { fontSize: 12, color: "rgba(245,247,255,0.6)" },
  change: { fontSize: 12, fontWeight: "700" },

  area: { ...theme.column, flex: 1, minHeight: 260, overflow: "hidden" },
  frame: { position: "absolute", left: 0, right: 0, height: AREA_H },
  countBox: { position: "absolute", right: "5%", top: 116, width: 110, alignItems: "flex-end" },
  big: { fontFamily: fonts.display, fontSize: 56, lineHeight: 60, color: theme.colors.text, fontVariant: ["tabular-nums"] },
  of: { fontSize: 14, color: "rgba(245,247,255,0.55)", fontWeight: "600" },
  phaseBox: { position: "absolute", left: "5%", top: 128, width: 110, gap: 4 },
  phase: { fontSize: 11, letterSpacing: 1, textTransform: "uppercase", fontWeight: "700" },
  phaseSub: { fontSize: 13, lineHeight: 17, color: "rgba(245,247,255,0.65)" },
  hint: { position: "absolute", left: 0, right: 0, bottom: 14, textAlign: "center", fontSize: 12, color: "rgba(245,247,255,0.55)" },

  done: {
    position: "absolute",
    left: 24,
    right: 24,
    top: 110,
    borderWidth: 1,
    borderColor: "rgba(244,205,126,0.35)",
    borderRadius: 26,
    padding: 20,
    alignItems: "center",
    gap: 10,
  },
  doneAr: { fontSize: 26, color: theme.colors.gold },
  doneTitle: { fontFamily: fonts.display, fontSize: 24, color: theme.colors.text },
  doneSub: { fontSize: 14, lineHeight: 20, color: "rgba(245,247,255,0.75)", textAlign: "center" },
  doneRow: { flexDirection: "row", gap: 8, alignSelf: "stretch", marginTop: 6 },
  doneBtn: { flex: 1, borderRadius: 999, padding: 13, alignItems: "center" },
  doneBtnText: { fontWeight: "700", fontSize: 14, color: theme.colors.text },

  footer: { ...theme.column, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingBottom: 34 },
  chip: { backgroundColor: theme.colors.surface2, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 12 },
  iconChip: { width: 42, alignItems: "center", paddingHorizontal: 0 },
  chipOff: { textDecorationLine: "line-through" },
  chipText: { fontWeight: "600", fontSize: 14, color: "rgba(245,247,255,0.85)" },
  lifetime: { flex: 1, textAlign: "right", fontSize: 12, lineHeight: 16, color: "rgba(245,247,255,0.6)" },
  lifetimeNum: { color: theme.colors.text, fontSize: 14, fontWeight: "700" },

  scrim: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
  sheet: {
    maxHeight: "80%",
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    borderWidth: 1,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 12,
    paddingHorizontal: 18,
  },
  grabber: { width: 40, height: 5, borderRadius: 3, backgroundColor: theme.colors.surface2, alignSelf: "center" },
  sheetTitle: { fontFamily: fonts.display, fontSize: 24, color: theme.colors.text, marginTop: 6, marginBottom: 8 },
  option: { padding: 14, borderRadius: 18, backgroundColor: theme.colors.field, borderWidth: 1, borderColor: "transparent", gap: 4 },
  optionTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 10 },
  optionTitle: { fontWeight: "700", color: theme.colors.text, flexShrink: 1 },
  optionAr: { fontSize: 18, color: theme.colors.gold, writingDirection: "rtl", textAlign: "right", flexShrink: 1 },
  optionRule: { fontSize: 12, color: "rgba(245,247,255,0.65)" },
  custom: {
    padding: 14,
    borderRadius: 18,
    backgroundColor: theme.colors.field,
    borderWidth: 1,
    borderColor: theme.colors.surface2,
    gap: 10,
  },
  input: {
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: theme.colors.surface2,
    borderRadius: 12,
    padding: 12,
    fontSize: 15,
    color: theme.colors.text,
  },
  targets: { flexDirection: "row", alignItems: "center", gap: 8 },
  targetLabel: { flex: 1, fontSize: 13, color: "rgba(245,247,255,0.65)" },
  target: { backgroundColor: theme.colors.surface2, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 14 },
  targetText: { fontWeight: "700", fontSize: 13, color: theme.colors.text },
  countThis: { borderRadius: 999, padding: 12, alignItems: "center" },
  countThisText: { fontWeight: "700", color: theme.colors.bg },
});
