import { useCallback, useEffect, useRef, useState } from "react";
import { useReduceMotion } from "@/lib/motion";
import { useTopPad } from "@/lib/insets";
import { View, Text, Pressable, StyleSheet, ActivityIndicator, Animated, AppState, Easing, Linking, Platform } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImageManipulator from "expo-image-manipulator";
import { router } from "expo-router";
import { theme } from "@/lib/theme";
import { ScreenSky } from "@/lib/KaabaSky";
import { ArtClock, ArtIcon } from "@/features/tools/ArtTile";
import { PRAYER_LABEL } from "@/lib/skin";
import { fonts } from "@/lib/ui";
import { cameraHelp, CameraProblem, openWebCamera } from "@/features/verify/camera";
import { locationHelp } from "@/lib/notice";
import { whereAmI } from "@/lib/whereAmI";
import { leave } from "@/lib/leave";
import { verifyPrayerImage, VerifyError, PLUS_REQUIRED, openPlusPaywall } from "@/features/verify/verifyPrayer";
import { usePlus, gateDecision } from "@/features/plus/plus";
import { GlassCard, GlassButton, GradientButton } from "@/lib/glass";
import { PlusBadge } from "@/features/plus/PlusBadge";
import { prayerTimesFor, currentPrayer, PrayerName } from "@/lib/prayerTimes";
import { getPrayerConfig } from "@/features/prayer/prayerSettings";
import { logPrayer, recomputeStreak, todaysPrayers, PrayerStatus, VerifyMethod } from "@/features/prayer/prayerLog";
import { computeNoor } from "@/features/companion/noor";
import { readShieldCounters } from "@/features/blocking/salahFocus";

type Phase = "camera" | "checking" | "fail";
type Window = { name: PrayerName; at: Date };

const ON_TIME_MS = 30 * 60_000;
const GREEN = theme.colors.primary;
const RED = theme.colors.danger;

/** The prayer window being credited, if location is available. */
async function activeWindow(): Promise<Window | null> {
  const at = await whereAmI();
  if (!at) return null;
  const times = prayerTimesFor(at.lat, at.lng, new Date(), await getPrayerConfig());
  return currentPrayer(times);
}

type Row = { name: string; status: string; verified: boolean };

function noorOf(rows: Row[], streak: number) {
  const c = readShieldCounters();
  return computeNoor({
    prayersOnTime: rows.filter((r) => r.status === "on_time").length,
    prayersLate: rows.filter((r) => r.status === "late").length,
    bypasses: c.bypass,
    resists: c.resist,
    blockedAppMinutes: Math.round(c.blockedSeconds / 60),
    streak,
  }).score;
}

/**
 * Log the active prayer and open the celebration. An existing honor log is
 * upgraded to verified but keeps its on-time/late status; a fresh log uses the
 * same 30-minute on-time rule as Today.
 */
async function creditAndCelebrate(win: Window, method: VerifyMethod, verified: boolean, reason?: string) {
  const before: Row[] = ((await todaysPrayers().catch(() => [])) as any[]).map((r) => ({
    name: r.name,
    status: r.status,
    verified: !!r.verified,
  }));
  const prev = before.find((r) => r.name === win.name);
  let status: PrayerStatus =
    prev && (prev.status === "on_time" || prev.status === "late")
      ? (prev.status as PrayerStatus)
      : Date.now() - win.at.getTime() < ON_TIME_MS
        ? "on_time"
        : "late";

  // The server has the final say on late vs on time and on whether the proof counted.
  const saved = await logPrayer({ name: win.name, scheduledAt: win.at, status, method, verified, share: false });
  status = saved.status;
  verified = saved.verified;
  const streak = await recomputeStreak().catch(() => saved.current_streak);

  const after: Row[] = [...before.filter((r) => r.name !== win.name), { name: win.name, status, verified }];
  router.replace({
    pathname: "/celebrate",
    params: {
      prayer: win.name,
      status,
      verified: verified ? "1" : "0",
      gain: String(noorOf(after, streak) - noorOf(before, streak)),
      streak: String(streak),
      done: after.map((r) => r.name).join(","),
      ...(reason ? { reason } : {}),
    },
  });
}

export default function Verify() {
  const topPad = useTopPad(72);
  const [perm, requestPerm, readPerm] = useCameraPermissions();
  const plus = usePlus();
  const [problem, setProblem] = useState<CameraProblem | null>(null);
  const [asking, setAsking] = useState(false);
  const [ready, setReady] = useState(false);
  // An old browser may never say whether the camera is allowed: ask instead of waiting.
  const [waited, setWaited] = useState(false);
  const cam = useRef<CameraView>(null);
  const [phase, setPhase] = useState<Phase>("camera");
  const [reason, setReason] = useState("");
  // When the server can't verify at all, retaking won't help.
  const [offline, setOffline] = useState(false);
  const [win, setWin] = useState<Window | null | undefined>(undefined); // undefined = still locating
  const scan = useRef(new Animated.Value(0)).current;
  const [frameH, setFrameH] = useState(0);

  const granted = !!perm?.granted;

  const locate = useCallback(async () => {
    setWin(undefined);
    const w = await activeWindow().catch(() => null);
    setWin(w);
    return !!w;
  }, []);

  // One question at a time: ask for location once the camera is settled.
  useEffect(() => {
    if (granted) locate();
  }, [granted, locate]);

  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 2500);
    return () => clearTimeout(t);
  }, []);

  // Back from the phone's settings: the camera may be allowed now.
  useEffect(() => {
    if (Platform.OS === "web") return;
    const sub = AppState.addEventListener("change", (v) => {
      if (v === "active") readPerm().then((p) => p.granted && setProblem(null)).catch(() => {});
    });
    return () => sub.remove();
  }, [readPerm]);

  const allowCamera = async () => {
    setAsking(true);
    try {
      if (Platform.OS === "web") {
        const result = await openWebCamera(navigator);
        if (result !== "ok") return setProblem(result);
      }
      const p = await requestPerm();
      setReady(false);
      setProblem(p.granted ? null : "blocked");
    } catch {
      setProblem("busy");
    } finally {
      setAsking(false);
    }
  };

  // Sweep the scan line while the photo is being checked.
  const reduceMotion = useReduceMotion();
  useEffect(() => {
    if (phase !== "checking") return;
    // Reduce Motion: hold the line still mid-frame; the "Checking" text carries the state.
    if (reduceMotion) {
      scan.setValue(0.5);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scan, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(scan, { toValue: 0, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [phase, scan, reduceMotion]);

  if (!perm && !waited) return <Center><ActivityIndicator color={GREEN} /></Center>;
  if (problem) {
    const help = cameraHelp(problem, Platform.OS);
    return (
      <Center>
        <ArtClock>
          <ArtIcon id="proof" size={92} />
        </ArtClock>
        <Text style={[s.title, { marginTop: 18 }]} accessibilityLiveRegion="polite">{help.title}</Text>
        <Text style={s.p}>{help.body}</Text>
        <GradientButton
          label={asking ? "Checking…" : help.label}
          disabled={asking}
          onPress={help.action === "settings" ? () => Linking.openSettings() : allowCamera}
          style={{ minWidth: 220 }}
        />
        <Pressable style={s.link} onPress={() => leave()} accessibilityRole="button">
          <Text style={s.linkText}>Use “I prayed” on Today instead</Text>
        </Pressable>
      </Center>
    );
  }
  if (!granted) {
    return (
      <Center>
        <ArtClock>
          <ArtIcon id="proof" size={92} />
        </ArtClock>
        <Text style={[s.title, { marginTop: 18 }]}>Camera access</Text>
        <Text style={s.p}>
          Proof Mode sends your photo of your prayer spot to Claude, an AI by Anthropic, to check it. We never save the photo.
        </Text>
        <GradientButton label={asking ? "Asking…" : "Allow camera"} disabled={asking} onPress={allowCamera} style={{ minWidth: 220 }} />
        <Pressable style={s.link} onPress={() => leave()} accessibilityRole="button">
          <Text style={s.linkText}>Not now</Text>
        </Pressable>
      </Center>
    );
  }

  const capture = async () => {
    if (!win) return;
    // Plus only, once enforced. The server checks too.
    if (gateDecision(plus) !== "allow") return openPlusPaywall();
    try {
      setPhase("checking");
      const shot = await cam.current?.takePictureAsync({ quality: 0.7, skipProcessing: true });
      if (!shot?.uri) throw new Error("no_image");

      // Downscale before upload: smaller = faster + cheaper vision call.
      const rendered = await ImageManipulator.ImageManipulator.manipulate(shot.uri)
        .resize({ width: 768 })
        .renderAsync();
      const small = await rendered.saveAsync({
        compress: 0.6,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      });

      const res = await verifyPrayerImage(small.base64!);
      setOffline(false);
      if (!res.passed) {
        setReason(res.reason || "Try a clearer angle of your prayer spot.");
        return setPhase("fail");
      }
      await creditAndCelebrate(win, "proof_ai", true, res.reason);
    } catch (e: any) {
      if (e instanceof VerifyError && e.code === PLUS_REQUIRED) return setPhase("camera"); // paywall is open
      setOffline(e instanceof VerifyError && e.code === "not_configured");
      setReason(e?.message || "Couldn't verify right now. Try again in a moment.");
      setPhase("fail");
    }
  };

  const useHonor = async () => {
    if (!win) return;
    try {
      await creditAndCelebrate(win, "honor", false);
    } catch (e: any) {
      setReason(e?.message ?? "Couldn't log the prayer. Try again.");
    }
  };

  const frame = phase === "fail" ? RED : GREEN;
  const caption =
    win === undefined
      ? "Finding the current prayer…"
      : win === null
        ? "We need your location to know which prayer to credit"
        : !ready
          ? "Starting the camera…"
          : phase === "checking"
          ? "Checking your prayer spot…"
          : `Crediting ${PRAYER_LABEL[win.name]} · checked by AI, never saved by us`;
  const canShoot = !!win && ready && phase === "camera";

  return (
    <View style={[s.wrap, { backgroundColor: "#000" }]}>
      <CameraView
        ref={cam}
        style={StyleSheet.absoluteFill}
        facing="back"
        onCameraReady={() => setReady(true)}
        onMountError={() => setProblem("busy")}
      />
      {/* Darken top and bottom so text stays legible over any scene. */}
      <View style={[s.shade, { top: 0, height: "22%", backgroundColor: "rgba(0,0,0,0.4)" }]} pointerEvents="none" />
      <View style={[s.shade, { bottom: 0, height: "38%", backgroundColor: "rgba(0,0,0,0.55)" }]} pointerEvents="none" />

      <View style={[s.overlay, { paddingTop: topPad }]}>
        <View style={s.hintRow}>
          <Text style={s.hint}>{phase === "fail" ? (offline ? "Proof Mode is offline" : "Not quite there yet") : "Point at your prayer mat or spot"}</Text>
          <PlusBadge />
        </View>

        <View style={s.frame} onLayout={(e) => setFrameH(e.nativeEvent.layout.height)}>
          {(["tl", "tr", "bl", "br"] as const).map((c) => (
            <View key={c} style={[s.corner, s[c], { borderColor: frame }]} />
          ))}
          {phase === "checking" && (
            <Animated.View
              style={[
                s.scan,
                {
                  // translateY only: the native driver can't animate layout props like `top`.
                  transform: [
                    { translateY: scan.interpolate({ inputRange: [0, 1], outputRange: [frameH * 0.08, frameH * 0.88] }) },
                  ],
                },
              ]}
            />
          )}
        </View>

        {phase === "fail" ? (
          <GlassCard style={[s.failCard, offline && { borderColor: "rgba(244,205,126,0.45)" }]}>
            <Text style={s.failTitle}>{offline ? "Log it with “I prayed”" : "Let's try again"}</Text>
            <Text style={s.failReason}>{reason}</Text>
            {offline ? (
              <GradientButton label="Use “I prayed”" onPress={useHonor} feedback="success" />
            ) : (
              <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <GlassButton label="Use “I prayed”" onPress={useHonor} textStyle={{ fontSize: 14 }} />
                </View>
                <View style={{ flex: 1 }}>
                  <GradientButton label="Retake" onPress={() => setPhase("camera")} textStyle={{ fontSize: 15 }} />
                </View>
              </View>
            )}
          </GlassCard>
        ) : (
          <>
            <Text style={s.caption}>{caption}</Text>
            {phase === "checking" ? (
              <View style={s.checking}>
                <ActivityIndicator color={theme.colors.bg} />
                <Text style={s.checkingText}>Verifying with AI…</Text>
              </View>
            ) : win === null ? (
              <GradientButton label="Use my location" onPress={async () => (await locate()) || locationHelp()} style={{ minWidth: 220 }} />
            ) : (
              <Pressable
                style={({ pressed }) => [s.shutter, !canShoot && { opacity: 0.4 }, pressed && { transform: [{ scale: 0.94 }] }]}
                onPress={capture}
                disabled={!canShoot}
                accessibilityRole="button"
                accessibilityLabel="Capture"
              >
                <View style={s.shutterInner} />
              </Pressable>
            )}
          </>
        )}

        <Pressable style={s.link} onPress={() => leave()} accessibilityRole="button">
          <Text style={[s.linkText, { color: "rgba(245,247,255,0.9)" }]}>Cancel</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <View style={[s.wrap, { alignItems: "center", justifyContent: "center", padding: 28 }]}>
      <ScreenSky />
      {children}
    </View>;
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  shade: { position: "absolute", left: 0, right: 0 },
  overlay: { flex: 1, alignItems: "center", paddingTop: 72, paddingHorizontal: 24, paddingBottom: 40 },
  hint: {
    color: "#fff",
    fontSize: 14,
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    overflow: "hidden",
  },
  frame: { flex: 1, width: "100%", marginVertical: 24 },
  corner: { position: "absolute", width: 36, height: 36 },
  tl: { left: 0, top: 0, borderLeftWidth: 3, borderTopWidth: 3, borderTopLeftRadius: 16 },
  tr: { right: 0, top: 0, borderRightWidth: 3, borderTopWidth: 3, borderTopRightRadius: 16 },
  bl: { left: 0, bottom: 0, borderLeftWidth: 3, borderBottomWidth: 3, borderBottomLeftRadius: 16 },
  br: { right: 0, bottom: 0, borderRightWidth: 3, borderBottomWidth: 3, borderBottomRightRadius: 16 },
  scan: {
    position: "absolute",
    top: 0,
    left: "6%",
    right: "6%",
    height: 2,
    backgroundColor: GREEN,
    shadowColor: GREEN,
    shadowOpacity: 1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },
  caption: { fontSize: 13, color: "rgba(255,255,255,0.85)", marginBottom: 18, textAlign: "center" },
  shutter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "rgba(255,255,255,0.3)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: "#fff",
  },
  shutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: "#fff" },
  checking: {
    backgroundColor: GREEN,
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  checkingText: { color: theme.colors.bg, fontWeight: "700" },
  hintRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  failCard: { width: "100%", gap: 12, borderColor: "rgba(255,122,107,0.45)" },
  failTitle: { fontFamily: fonts.display, fontSize: 20, color: theme.colors.text },
  failReason: { fontSize: 14, lineHeight: 20, color: "rgba(245,247,255,0.8)", marginTop: -8 },
  title: { fontFamily: fonts.display, color: theme.colors.text, fontSize: 26, textAlign: "center" },
  p: { color: theme.colors.textDim, fontSize: 15, textAlign: "center", marginTop: 8, marginBottom: 24, lineHeight: 21, maxWidth: 440 },
  link: { marginTop: 14, padding: 8 },
  linkText: { color: theme.colors.textDim, fontWeight: "600" },
});
