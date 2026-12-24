import { useEffect, useState, useRef } from "react";
import { useTopPad } from "@/lib/insets";
import { View, Text, Pressable, StyleSheet, ScrollView, Alert, AppState, Platform } from "react-native";
import * as Location from "expo-location";
import { Redirect, router } from "expo-router";
import { theme } from "@/lib/theme";
import { FEATURES } from "@/lib/features";
import { useTone } from "@/lib/tone";
import ScreenTime from "@modules/screen-time";
import { prayerTimesFor, DEFAULT_CONFIG, PRAYERS, PrayerName, currentPrayer } from "@/lib/prayerTimes";
import { getPrayerConfig } from "@/features/prayer/prayerSettings";
import { PRAYER_LABEL } from "@/lib/skin";
import { AccentText, Toggle, fonts } from "@/lib/ui";
import {
  ensureAuthorized,
  chooseBlockedApps,
  setMode,
  enableFocus,
  disableFocus,
  blockNow,
  unblockNow,
  readShieldCounters,
  savedFocusState,
  FocusMode,
} from "@/features/blocking/salahFocus";
import { acceptDisclosure } from "@/features/blocking/disclosure";
import { selectionLabel } from "@/features/blocking/androidSchedule";
import { AndroidDisclosure } from "@/features/blocking/AndroidDisclosure";
import { AppPicker } from "@/features/blocking/AppPicker";
import { usePlus, canUse } from "@/features/plus/plus";
import { ScreenSky } from "@/lib/KaabaSky";
import { GlassCard, GradientButton } from "@/lib/glass";
import { ArtClock, ArtIcon } from "@/features/tools/ArtTile";
import { PlusBadge } from "@/features/plus/PlusBadge";

const WINDOW_MIN = DEFAULT_CONFIG.focusMinutes;
/** Android pauses apps with an accessibility service (and our own picker); iOS uses Screen Time. */
const ANDROID = Platform.OS === "android";
const PERM_NAME = ANDROID ? "App blocking" : "Screen Time";

/** Hidden in this release (see src/lib/features.ts); old links go to Tools. */
export default function FocusRoute() {
  return FEATURES.appLocking ? <Focus /> : <Redirect href="/tools" />;
}

function Focus() {
  const topPad = useTopPad(62);
  const tone = useTone();
  const supported = ScreenTime.isSupported();
  const plus = usePlus();
  const plusTag = plus.enforced && !plus.isPlus ? " · Plus" : "";
  const gate = (reason: string) => router.push({ pathname: "/paywall", params: { reason } });
  const [authorized, setAuthorized] = useState(false);
  const [summary, setSummary] = useState({ applications: 0, categories: 0, webDomains: 0 });
  const [mode, setModeState] = useState<FocusMode>("honor");
  const [armed, setArmed] = useState(0);
  const [brick, setBrick] = useState(false);
  const [times, setTimes] = useState<Record<PrayerName, Date> | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [toast, setToast] = useState<string | null>(null);
  const [showDisclosure, setShowDisclosure] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const flash = (msg: string) => {
    clearTimeout(toastTimer.current);
    setToast(msg);
    toastTimer.current = setTimeout(() => setToast(null), 2400);
  };

  useEffect(() => {
    const refresh = () => {
      setAuthorized(ScreenTime.authorizationStatus() === "approved");
      setSummary(ScreenTime.getSelectionSummary());
    };
    refresh();
    // Android keeps the schedule, Brick Mode and unlock method on the phone; show them.
    const saved = savedFocusState();
    if (saved) {
      if (saved.armed) setArmed(PRAYERS.length);
      setBrick(saved.brick);
      setModeState(saved.mode);
    }
    // Back from Accessibility settings: pick up the new state.
    const sub = AppState.addEventListener("change", (st) => {
      if (st === "active") refresh();
    });
    // Prayer times only if location was already granted — no prompt from this tab.
    (async () => {
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status !== "granted") return;
      const pos = await Location.getLastKnownPositionAsync();
      if (pos) setTimes(prayerTimesFor(pos.coords.latitude, pos.coords.longitude, new Date(), await getPrayerConfig()));
    })();
    const iv = setInterval(() => setNow(new Date()), 30_000);
    return () => {
      clearInterval(iv);
      clearTimeout(toastTimer.current);
      sub.remove();
    };
  }, []);

  const blocked = summary.applications + summary.categories;
  const counters = readShieldCounters();

  // Is a prayer window locking apps right now?
  const cur = times ? currentPrayer(times, now) : null;
  const inWindow =
    !!cur && now.getTime() >= cur.at.getTime() && now.getTime() < cur.at.getTime() + WINDOW_MIN * 60_000;
  const locked = brick || (armed > 0 && inWindow);

  const authorize = async () => {
    // Google Play: show the disclosure, and open Settings only after "Agree".
    if (ANDROID) return setShowDisclosure(true);
    const ok = await ensureAuthorized();
    setAuthorized(ok);
    if (!ok) Alert.alert("Screen Time needed", "Allow Screen Time access to block apps during salah.");
  };
  const agreeDisclosure = async () => {
    setShowDisclosure(false);
    await acceptDisclosure();
    setAuthorized(await ensureAuthorized());
  };
  const pick = async () => {
    // Android's list needs no permission; Apple's picker needs Screen Time first.
    if (ANDROID) return setShowPicker(true);
    if (!authorized) return flash("Allow Screen Time first");
    setSummary(await chooseBlockedApps());
  };
  const toggleMode = (m: FocusMode) => {
    if (m === "proof" && !canUse("proof", plus)) return gate("Unlock with a photo of your prayer spot.");
    setModeState(m);
    setMode(m);
  };
  const toggleArm = async () => {
    if (!authorized) return flash(`Allow ${PERM_NAME} first`);
    if (armed > 0) {
      disableFocus();
      setArmed(0);
      return flash("Scheduled focus off");
    }
    if (!blocked) return flash("Choose what to lock first");
    try {
      const n = await enableFocus();
      setArmed(n);
      flash(`Armed · ${n} prayer windows today`);
    } catch (e: any) {
      Alert.alert(
        "Couldn't arm Salah Focus",
        e?.message === "location_denied" ? "Allow location so we can find today's prayer times." : e?.message
      );
    }
  };
  const toggleBrick = () => {
    if (!brick && !canUse("brick", plus)) return gate("Block everything for deep focus.");
    if (!authorized) return flash(`Allow ${PERM_NAME} first`);
    const on = !brick;
    setBrick(on);
    on ? blockNow() : unblockNow();
    flash(on ? "Brick Mode on · everything locked" : "Brick Mode off");
  };

  if (!supported) {
    return (
      <View style={[s.wrap, s.center]}>
        <ScreenSky />
        <ArtClock>
          <ArtIcon id="focus" size={84} />
        </ArtClock>
        <Text style={s.title}>App blocking needs the installed app</Text>
        <Text style={[s.p, { textAlign: "center" }]}>
          {ANDROID
            ? "Pausing apps at salah works in the installed MuslimProMax app from Google Play, not in Expo Go."
            : "Locking apps at salah uses Apple's Screen Time, which only works in the installed iPhone app, not in Expo Go or the Simulator."}
        </Text>
        <GlassCard style={s.proofCard}>
          <Text style={s.proofTitle}>Proof Mode works here</Text>
          <Text style={[s.p, { textAlign: "center" }]}>
            Prayed? Take a photo of your prayer spot and the current salah is logged as verified.
          </Text>
          <GradientButton label="Verify a prayer with a photo" onPress={() => router.push("/verify")} style={{ marginTop: 4 }} textStyle={{ fontSize: 15 }} />
        </GlassCard>
      </View>
    );
  }

  const heroTitle = brick
    ? "Brick Mode is on"
    : locked && cur
      ? `Locked for ${PRAYER_LABEL[cur.name]}`
      : armed > 0
        ? "Armed for today"
        : "Not armed yet";
  const heroDot = locked ? theme.colors.gold : armed > 0 ? theme.colors.primary : "rgba(245,247,255,0.3)";
  const heroRing = locked ? "rgba(244,205,126,0.25)" : armed > 0 ? "rgba(61,220,151,0.2)" : "transparent";

  const selText = ANDROID
    ? selectionLabel(summary.applications)
    : blocked
    ? [
        summary.applications && `${summary.applications} ${summary.applications === 1 ? "app" : "apps"}`,
        summary.categories && `${summary.categories} ${summary.categories === 1 ? "category" : "categories"}`,
      ]
        .filter(Boolean)
        .join(" · ")
    : "Nothing selected";

  return (
    <View style={s.wrap}>
      <ScreenSky />
      <ScrollView contentContainerStyle={[s.content, { paddingTop: topPad }]} showsVerticalScrollIndicator={false}>
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <ArtClock>
              <ArtIcon id="focus" size={48} />
            </ArtClock>
            <Text style={s.h1}>Salah Focus</Text>
            <PlusBadge />
          </View>
          <Text style={s.p}>Distracting apps lock while it's time to pray. Your choices stay private, even from us.</Text>
        </View>

        {/* Status hero */}
        <GlassCard style={[s.hero, locked && { borderColor: "rgba(244,205,126,0.5)" }]}>
          <View style={s.between}>
            <View style={s.heroTitleRow}>
              <View style={[s.heroDot, { backgroundColor: heroDot, borderColor: heroRing }]} />
              <Text style={s.heroTitle}>{heroTitle}</Text>
            </View>
            <Text style={s.faint}>{WINDOW_MIN} min windows</Text>
          </View>

          <View style={s.windows}>
            {PRAYERS.map((p) => {
              const active = locked && !brick && cur?.name === p;
              return (
                <View key={p} style={s.window}>
                  <View
                    style={[
                      s.windowBar,
                      {
                        backgroundColor: active
                          ? theme.colors.primary
                          : armed > 0
                            ? theme.colors.surface2
                            : "rgba(245,247,255,0.06)",
                      },
                    ]}
                  />
                  <Text
                    style={[
                      s.windowLabel,
                      active && { color: theme.colors.text, fontWeight: "800" },
                    ]}
                  >
                    {PRAYER_LABEL[p]}
                  </Text>
                </View>
              );
            })}
          </View>

          <View style={s.stats}>
            <Stat n={counters.resist} label="resisted" />
            <Stat n={counters.bypass} label="bypassed" />
            <Stat n={`${Math.round(counters.blockedSeconds / 60)}m`} label="in blocked apps" />
          </View>

          {armed > 0 ? (
            <Pressable onPress={toggleArm} accessibilityRole="button" style={s.armOff}>
              <Text style={s.armText}>Turn off scheduled focus</Text>
            </Pressable>
          ) : (
            <GradientButton label="Arm for today · 5 windows" onPress={toggleArm} textStyle={{ fontSize: 15 }} />
          )}
        </GlassCard>

        {/* Permission: Screen Time on iPhone, the Salah Focus accessibility service on Android. */}
        <GlassCard style={s.rowCard}>
          <ArtIcon id="hourglass" size={42} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.cardTitle}>{PERM_NAME}</Text>
            <Text style={s.sub}>
              {authorized
                ? ANDROID
                  ? "On · only sees which app is open"
                  : "Allowed"
                : ANDROID
                  ? "Turn on in Accessibility settings"
                  : "Needed to lock apps"}
            </Text>
          </View>
          {!authorized && (
            <Pressable
              onPress={authorize}
              accessibilityRole="button"
              accessibilityLabel={`Allow ${PERM_NAME}`}
              hitSlop={8}
              style={[s.smallBtn, { backgroundColor: tone.accent }]}
            >
              <Text style={s.smallBtnText}>Allow</Text>
            </Pressable>
          )}
        </GlassCard>

        {/* Blocked selection. iPhone: Apple's private picker, we only see counts. Android: our list, kept on the phone. */}
        <Pressable onPress={pick} accessibilityRole="button" accessibilityLabel={`Blocked apps, ${selText}. Edit`}>
          <GlassCard style={s.rowCard}>
          <View style={s.iconTile}>
            <Text style={s.count}>{blocked}</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.cardTitle}>Blocked apps</Text>
            <Text style={s.sub}>{selText}</Text>
          </View>
          <AccentText style={s.edit}>Edit</AccentText>
          </GlassCard>
        </Pressable>

        {/* Unlock method */}
        <GlassCard style={{ gap: 12 }}>
          <Text style={s.cardTitle}>Unlock with</Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <ModeChip label="Honor" sub="Tap “I prayed”" active={mode === "honor"} onPress={() => toggleMode("honor")} />
            <ModeChip label={`Proof${plusTag}`} sub="Scan with camera" active={mode === "proof"} onPress={() => toggleMode("proof")} />
          </View>
          {mode === "proof" && (
            <Pressable onPress={() => router.push("/verify")} accessibilityRole="button" style={s.ghostBtn}>
              <Text style={s.ghostText}>Try Proof Mode now</Text>
            </Pressable>
          )}
        </GlassCard>

        {/* Brick Mode */}
        <GlassCard style={s.rowCard}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[s.cardTitle, { fontWeight: "700", fontSize: 16 }]}>Brick Mode{plusTag}</Text>
            <Text style={s.sub}>Block everything now for deep focus.</Text>
          </View>
          <Toggle value={brick} onPress={toggleBrick} accessibilityLabel="Brick Mode" />
        </GlassCard>
      </ScrollView>

      {ANDROID && (
        <>
          <AndroidDisclosure visible={showDisclosure} onAgree={agreeDisclosure} onDecline={() => setShowDisclosure(false)} />
          <AppPicker
            visible={showPicker}
            onClose={() => setShowPicker(false)}
            onSaved={(n) => {
              setSummary(ScreenTime.getSelectionSummary());
              flash(n ? `${selectionLabel(n)} will pause at prayer time` : "No apps will pause");
            }}
          />
        </>
      )}

      {toast && (
        <View style={s.toastWrap} pointerEvents="none">
          <Text style={s.toast}>{toast}</Text>
        </View>
      )}
    </View>
  );
}

function Stat({ n, label }: { n: number | string; label: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statN}>{n}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

function ModeChip({
  label,
  sub,
  active,
  onPress,
}: {
  label: string;
  sub: string;
  active: boolean;
  onPress: () => void;
}) {
  const { accent } = useTone();
  const fg = active ? theme.colors.bg : theme.colors.text;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      style={[s.chip, { backgroundColor: active ? accent : theme.colors.surface2 }]}
    >
      <Text style={[s.chipLabel, { color: fg }]}>{label}</Text>
      <Text style={[s.chipSub, { color: fg }]}>{sub}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  proofCard: {
    marginTop: 18,
    alignSelf: "stretch",
    maxWidth: 440,
    padding: 18,
    gap: 10,
    alignItems: "center",
  },
  proofTitle: { fontWeight: "700", fontSize: 16, color: theme.colors.text },
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  center: { justifyContent: "center", alignItems: "center", padding: 24, gap: 10 },
  content: { ...theme.column, paddingHorizontal: 20, paddingTop: 62, paddingBottom: 120, gap: 12 },
  h1: { fontFamily: fonts.display, fontSize: 32, color: theme.colors.text },
  title: { color: theme.colors.text, fontSize: 20, fontWeight: "700", textAlign: "center" },
  p: { color: "rgba(245,247,255,0.7)", fontSize: 14, lineHeight: 20 },
  faint: { fontSize: 13, color: "rgba(245,247,255,0.6)" },
  between: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },

  hero: { padding: 18, gap: 16 },
  heroTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  heroDot: { width: 16, height: 16, borderRadius: 8, borderWidth: 4 },
  heroTitle: { fontWeight: "700", fontSize: 16, color: theme.colors.text },

  windows: { flexDirection: "row", gap: 6 },
  window: { flex: 1, alignItems: "center", gap: 6 },
  windowBar: { height: 6, width: "100%", borderRadius: 3 },
  windowLabel: { fontSize: 12, color: "rgba(245,247,255,0.7)", fontWeight: "500" },

  stats: { flexDirection: "row", gap: 10 },
  stat: { flex: 1, backgroundColor: theme.colors.surface2, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, gap: 2 },
  statN: { fontSize: 20, fontWeight: "800", color: theme.colors.text },
  statLabel: { fontSize: 13, color: "rgba(245,247,255,0.7)" },

  armOff: { borderRadius: 999, padding: 14, alignItems: "center", borderWidth: 1, borderColor: theme.colors.glassBorder },
  armText: { fontWeight: "700", color: "rgba(245,247,255,0.75)" },

  rowCard: { flexDirection: "row", alignItems: "center", gap: 14 },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: theme.colors.surface2,
    alignItems: "center",
    justifyContent: "center",
  },
  count: { color: theme.colors.gold, fontWeight: "800" },
  cardTitle: { fontWeight: "600", color: theme.colors.text, fontSize: 15 },
  sub: { fontSize: 13, color: "rgba(245,247,255,0.7)" },
  edit: { fontWeight: "700", fontSize: 14 },
  smallBtn: { borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14, minHeight: 36, justifyContent: "center" },
  smallBtnText: { color: theme.colors.bg, fontWeight: "700", fontSize: 14 },

  chip: { flex: 1, borderRadius: 16, padding: 14, alignItems: "center", gap: 2 },
  chipLabel: { fontWeight: "700", fontSize: 15 },
  chipSub: { fontSize: 12, opacity: 0.75 },
  ghostBtn: { borderWidth: 1, borderColor: theme.colors.surface2, borderRadius: 999, padding: 12, alignItems: "center" },
  ghostText: { fontWeight: "600", color: "rgba(245,247,255,0.8)" },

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
