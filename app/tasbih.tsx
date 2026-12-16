import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Animated,
  PanResponder,
  Modal,
  ScrollView,
  TextInput,
  AccessibilityActionEvent,
} from "react-native";
import { router } from "expo-router";
import Svg, { Defs, RadialGradient, LinearGradient, Stop, Rect, Line, Circle } from "react-native-svg";
import { theme } from "@/lib/theme";
import { fonts, useSvgId } from "@/lib/ui";
import {
  DHIKR,
  Dhikr,
  customDhikr,
  CUSTOM_TARGETS,
  CUSTOM_MAX_LEN,
  BEAD_SIZE,
  BeadKind,
  GAP_TOP,
  GAP_BOTTOM,
  beadItems,
  layoutBeads,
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
import {
  feedback,
  preloadSounds,
  releaseSounds,
  loadFeedbackPrefs,
  saveFeedbackPrefs,
  type FeedbackPrefs,
} from "@/features/content/tasbihFeedback";
import { NightSky } from "@/lib/NightSky";

const AREA_H = 440;
const FADE = 62;

/** One bead, drawn with its material's gradient. */
function Bead({ kind, m }: { kind: BeadKind; m: Material }) {
  const [w, h] = BEAD_SIZE[kind];
  // Unique per bead: on iOS, gradient ids can collide across separate Svg
  // views, and when one bead unmounts the others lose their fill and vanish.
  const id = useSvgId(`bead-${kind}-`);
  return (
    <Svg width={w} height={h}>
      <Defs>
        {kind === "marker" ? (
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset={0} stopColor={m.marker[0]} />
            <Stop offset={1} stopColor={m.marker[1]} />
          </LinearGradient>
        ) : (
          <RadialGradient id={id} cx="0.34" cy="0.27" fx="0.34" fy="0.27" r="0.98">
            {(kind === "imam" ? m.imam : m.bead).map(([o, c]) => (
              <Stop key={o} offset={o} stopColor={c} />
            ))}
          </RadialGradient>
        )}
      </Defs>
      {kind === "bead" ? (
        <Circle cx={w / 2} cy={h / 2} r={w / 2} fill={`url(#${id})`} />
      ) : (
        <Rect x={0} y={0} width={w} height={h} rx={kind === "marker" ? 6 : 15} fill={`url(#${id})`} />
      )}
    </Svg>
  );
}

export default function Tasbih() {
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
  const fadeTopId = useSvgId("tasbih-fade-top-");
  /** Extra room above/below the 440pt frame on taller screens; beads fill it too. */
  const margin = Math.max(0, (areaH - AREA_H) / 2);
  const fadeBottomId = useSvgId("tasbih-fade-bottom-");
  const [picker, setPicker] = useState(false);
  const [customText, setCustomText] = useState("");
  const [customTarget, setCustomTarget] = useState(33);

  const m: Material = MATERIALS[matId];
  const items = useMemo(() => beadItems(dhikr.target), [dhikr.target]);
  const geo = useMemo(() => layoutBeads(items, count), [items, count]);

  // Per-bead animated offsets, keyed by item index.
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
  /** Screen positions just before a count change, so beads can spring from there. */
  const settleFrom = useRef<Map<number, number> | null>(null);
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
    if (!from) {
      offsets.forEach((v) => v.setValue(0));
      return;
    }
    const anims: Animated.CompositeAnimation[] = [];
    from.forEach((pos, k) => {
      const v = off(k);
      v.setValue(pos - geo.tops[k]);
      anims.push(Animated.spring(v, { toValue: 0, useNativeDriver: false, speed: 22, bounciness: 9 }));
    });
    Animated.parallel(anims).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo]);

  const snapshot = () => {
    const map = new Map<number, number>();
    geo.tops.forEach((t, k) => {
      if (t > -80 && t < AREA_H + 80) map.set(k, t + valueOf(k));
    });
    settleFrom.current = map;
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
      snapshot();
      setCount(c);
      if (dhikr.mode === "open" || beyond) {
        clearTimeout(roundTimer.current);
        roundTimer.current = setTimeout(() => {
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
    snapshot();
    setCount(c);
  };

  const doUndo = () => {
    if (!count) return;
    feedback("undo", matId, fb);
    bump(-1);
    snapshot();
    setDone(false);
    setCount(count - 1);
  };

  const restart = (d: Dhikr = dhikr) => {
    clearTimeout(roundTimer.current);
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
          let dy = gs.dy;
          dy = dy > 0 ? (canDown ? Math.min(dy, g.down) : 0) : canUp ? Math.max(dy, -g.up) : 0;
          drag.current.dy = dy;
          if (dy >= 0) {
            off(g.split).setValue(dy);
            for (let k = g.undoStart; k < g.split; k++) off(k).setValue(0);
          } else {
            off(g.split).setValue(0);
            for (let k = g.undoStart; k < g.split; k++) off(k).setValue(dy);
          }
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
            Animated.parallel(
              [g.split, ...Array.from({ length: g.split - g.undoStart }, (_, i) => g.undoStart + i)].map((k) =>
                Animated.spring(off(k), { toValue: 0, useNativeDriver: false, speed: 22, bounciness: 9 })
              )
            ).start();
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
      <NightSky mode="night" />
      <View style={s.header}>
        <Pressable onPress={() => router.back()} style={s.back} accessibilityRole="button" accessibilityLabel="Back">
          <Text style={s.backText}>‹</Text>
        </Pressable>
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
              <View style={[s.matDot, { backgroundColor: MATERIALS[id].bead[1][1] }]} />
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
          <Text style={s.change}>· Change</Text>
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
        <View style={[s.cord, { backgroundColor: m.cord, top: -margin, bottom: -margin }]} />
        {items.map((it, k) => {
          const top = geo.tops[k];
          if (top < -margin - 80 || top > AREA_H + margin + 80) return null;
          const [w] = BEAD_SIZE[it.k];
          return (
            <Animated.View
              key={k}
              pointerEvents="none"
              style={[
                s.bead,
                {
                  top,
                  marginLeft: -w / 2,
                  shadowColor: m.glow ? m.glow : "#000",
                  transform: [{ translateY: off(k) }],
                },
              ]}
            >
              <Bead kind={it.k} m={m} />
            </Animated.View>
          );
        })}

        {/* Fade the string into the background at both ends. */}
        <Svg
          style={{ position: "absolute", left: 0, right: 0, top: -margin, height: AREA_H + 2 * margin }}
          pointerEvents="none"
        >
          <Defs>
            <LinearGradient id={fadeTopId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset={0} stopColor={theme.colors.bg} stopOpacity={1} />
              <Stop offset={1} stopColor={theme.colors.bg} stopOpacity={0} />
            </LinearGradient>
            <LinearGradient id={fadeBottomId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset={0} stopColor={theme.colors.bg} stopOpacity={0} />
              <Stop offset={1} stopColor={theme.colors.bg} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width="100%" height={FADE} fill={`url(#${fadeTopId})`} />
          <Rect x={0} y={AREA_H + 2 * margin - FADE} width="100%" height={FADE} fill={`url(#${fadeBottomId})`} />
          <Line x1="38%" x2="62%" y1={GAP_TOP + margin} y2={GAP_TOP + margin} stroke="rgba(244,205,126,0.22)" strokeDasharray="3 3" />
          <Line x1="38%" x2="62%" y1={GAP_BOTTOM + margin} y2={GAP_BOTTOM + margin} stroke="rgba(244,205,126,0.22)" strokeDasharray="3 3" />
        </Svg>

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
          <View style={s.done}>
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
                onPress={() => (isSet ? router.back() : restart())}
                accessibilityRole="button"
              >
                <Text style={s.doneBtnText}>{isSet ? "Close" : "Start over"}</Text>
              </Pressable>
              <Pressable
                style={[s.doneBtn, { backgroundColor: theme.colors.primary }]}
                onPress={() => {
                  if (isSet) return restart();
                  setDone(false);
                  setBeyond(true);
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
        <View style={s.sheet}>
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
                  style={[s.option, on && s.optionOn]}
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
            <View style={[s.custom, dhikr.id === "custom" && { borderColor: "rgba(127,224,194,0.5)" }]}>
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
                    style={[s.target, n === customTarget && { backgroundColor: theme.colors.primary }]}
                  >
                    <Text style={[s.targetText, n === customTarget && { color: theme.colors.bg }]}>{n}</Text>
                  </Pressable>
                ))}
              </View>
              <Pressable
                style={s.countThis}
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
  header: { paddingTop: 58, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", gap: 12 },
  back: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.colors.surface2,
    alignItems: "center",
    justifyContent: "center",
  },
  backText: { color: theme.colors.text, fontSize: 22, marginTop: -2 },
  h1: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30, color: theme.colors.text },
  headSub: { fontSize: 13, color: "rgba(245,247,255,0.6)" },
  mats: { flexDirection: "row", gap: 4 },
  matRing: { padding: 2, borderRadius: 15, borderWidth: 2, borderColor: "transparent" },
  matDot: { width: 20, height: 20, borderRadius: 10 },

  card: {
    marginTop: 14,
    marginHorizontal: 20,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: "rgba(16,23,58,0.7)",
    borderWidth: 1,
    borderColor: "rgba(245,247,255,0.08)",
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
  change: { fontSize: 12, color: theme.colors.primary, fontWeight: "700" },

  area: { flex: 1, minHeight: 260, overflow: "hidden" },
  frame: { position: "absolute", left: 0, right: 0, height: AREA_H },
  cord: { position: "absolute", left: "50%", marginLeft: -1, width: 2, top: 0, bottom: 0 },
  bead: {
    position: "absolute",
    left: "50%",
    shadowOpacity: 0.45,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 3 },
  },
  countBox: { position: "absolute", right: 18, top: 166, width: 110, alignItems: "flex-end" },
  big: { fontFamily: fonts.display, fontSize: 56, lineHeight: 60, color: theme.colors.text, fontVariant: ["tabular-nums"] },
  of: { fontSize: 14, color: "rgba(245,247,255,0.55)", fontWeight: "600" },
  phaseBox: { position: "absolute", left: 18, top: 178, width: 110, gap: 4 },
  phase: { fontSize: 11, letterSpacing: 1, textTransform: "uppercase", fontWeight: "700" },
  phaseSub: { fontSize: 13, lineHeight: 17, color: "rgba(245,247,255,0.65)" },
  hint: { position: "absolute", left: 0, right: 0, bottom: 14, textAlign: "center", fontSize: 12, color: "rgba(245,247,255,0.55)" },

  done: {
    position: "absolute",
    left: 24,
    right: 24,
    top: 110,
    backgroundColor: "rgba(16,23,58,0.96)",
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

  footer: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingBottom: 34 },
  chip: { backgroundColor: theme.colors.surface2, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 12 },
  iconChip: { width: 42, alignItems: "center", paddingHorizontal: 0 },
  chipOff: { textDecorationLine: "line-through" },
  chipText: { fontWeight: "600", fontSize: 14, color: "rgba(245,247,255,0.85)" },
  lifetime: { flex: 1, textAlign: "right", fontSize: 12, lineHeight: 16, color: "rgba(245,247,255,0.6)" },
  lifetimeNum: { color: theme.colors.text, fontSize: 14, fontWeight: "700" },

  scrim: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
  sheet: {
    maxHeight: "80%",
    backgroundColor: "rgba(255,255,255,0.06)", borderWidth: 1, borderColor: "rgba(255,255,255,0.11)",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 12,
    paddingHorizontal: 18,
  },
  grabber: { width: 40, height: 5, borderRadius: 3, backgroundColor: theme.colors.surface2, alignSelf: "center" },
  sheetTitle: { fontFamily: fonts.display, fontSize: 24, color: theme.colors.text, marginTop: 6, marginBottom: 8 },
  option: { padding: 14, borderRadius: 18, backgroundColor: theme.colors.bg, borderWidth: 1, borderColor: "transparent", gap: 4 },
  optionOn: { backgroundColor: theme.colors.surface2, borderColor: "rgba(127,224,194,0.5)" },
  optionTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 10 },
  optionTitle: { fontWeight: "700", color: theme.colors.text, flexShrink: 1 },
  optionAr: { fontSize: 18, color: theme.colors.gold, writingDirection: "rtl", textAlign: "right", flexShrink: 1 },
  optionRule: { fontSize: 12, color: "rgba(245,247,255,0.65)" },
  custom: {
    padding: 14,
    borderRadius: 18,
    backgroundColor: theme.colors.bg,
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
  countThis: { backgroundColor: theme.colors.primary, borderRadius: 999, padding: 12, alignItems: "center" },
  countThisText: { fontWeight: "700", color: theme.colors.bg },
});
