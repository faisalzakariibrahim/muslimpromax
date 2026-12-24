import { useEffect, useRef, useState } from "react";
import { useTopPad } from "@/lib/insets";
import { useReduceMotion } from "@/lib/motion";
import { View, Text, Pressable, StyleSheet, ActivityIndicator, Animated, Easing } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImageManipulator from "expo-image-manipulator";
import * as Location from "expo-location";
import { router } from "expo-router";
import { theme } from "@/lib/theme";
import { PRAYER_LABEL } from "@/lib/skin";
import { fonts } from "@/lib/ui";
import { verifyPrayerImage, VerifyError } from "@/features/verify/verifyPrayer";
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
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== "granted") return null;
  const pos = (await Location.getLastKnownPositionAsync()) ?? (await Location.getCurrentPositionAsync({}));
  const times = prayerTimesFor(pos.coords.latitude, pos.coords.longitude, new Date(), await getPrayerConfig());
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
  const status: PrayerStatus =
    prev && (prev.status === "on_time" || prev.status === "late")
      ? (prev.status as PrayerStatus)
      : Date.now() - win.at.getTime() < ON_TIME_MS
        ? "on_time"
        : "late";

  await logPrayer({ name: win.name, scheduledAt: win.at, status, method, verified, share: false });
  const streak = await recomputeStreak().catch(() => 0);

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
  const [perm, requestPerm] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [phase, setPhase] = useState<Phase>("camera");
  const [reason, setReason] = useState("");
  // When the server can't verify at all, retaking won't help.
  const [offline, setOffline] = useState(false);
  const [win, setWin] = useState<Window | null | undefined>(undefined); // undefined = still locating
  const scan = useRef(new Animated.Value(0)).current;
  const [frameH, setFrameH] = useState(0);

  useEffect(() => {
    activeWindow()
      .then(setWin)
      .catch(() => setWin(null));
  }, []);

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

  if (!perm) return <Center><ActivityIndicator color={GREEN} /></Center>;
  if (!perm.granted) {
    return (
      <Center>
        <Text style={s.title}>Camera access</Text>
        <Text style={s.p}>
          Proof Mode confirms you prayed by looking at your prayer spot. The photo is analyzed and never stored.
        </Text>
        <Pressable style={s.btn} onPress={requestPerm} accessibilityRole="button">
          <Text style={s.btnText}>Allow camera</Text>
        </Pressable>
        <Pressable style={s.link} onPress={() => router.back()} accessibilityRole="button">
          <Text style={s.linkText}>Not now</Text>
        </Pressable>
      </Center>
    );
  }

  const capture = async () => {
    if (!win) return;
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
        ? "Allow location so we know which prayer to credit"
        : phase === "checking"
          ? "Checking your prayer spot…"
          : `Crediting ${PRAYER_LABEL[win.name]} · photo analyzed, never stored`;
  const canShoot = !!win && phase === "camera";

  return (
    <View style={[s.wrap, { backgroundColor: "#000" }]}>
      <CameraView ref={cam} style={StyleSheet.absoluteFill} facing="back" />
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
          <GlassCard style={[s.failCard, offline && { borderColor: "rgba(244,205,126,0.45)" }]} intensity={50}>
            <Text style={s.failTitle}>{offline ? "Log it with “I prayed”" : "Let's try again"}</Text>
            <Text style={s.failReason}>{reason}</Text>
            {offline ? (
              <GradientButton label="Use “I prayed”" onPress={useHonor} feedback="success" />
            ) : (
              <View style={{ flexDirection: "row", gap: 8 }}>
                <GlassButton label="Use “I prayed”" onPress={useHonor} style={{ flex: 1 }} textStyle={{ fontSize: 14 }} />
                <GradientButton label="Retake" onPress={() => setPhase("camera")} style={{ flex: 1 }} textStyle={{ fontSize: 15 }} />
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

        <Pressable style={s.link} onPress={() => router.back()} accessibilityRole="button">
          <Text style={[s.linkText, { color: "rgba(245,247,255,0.9)" }]}>Cancel</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <View style={[s.wrap, { alignItems: "center", justifyContent: "center", padding: 28 }]}>{children}</View>;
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
  half: { flex: 1, borderRadius: 999, padding: 12, alignItems: "center" },
  halfText: { fontWeight: "700", fontSize: 14 },
  title: { fontFamily: fonts.display, color: theme.colors.text, fontSize: 26, textAlign: "center" },
  p: { color: theme.colors.textDim, fontSize: 15, textAlign: "center", marginTop: 8, marginBottom: 24, lineHeight: 21 },
  btn: { backgroundColor: GREEN, borderRadius: 999, paddingVertical: 15, paddingHorizontal: 28, alignItems: "center", minWidth: 220 },
  btnText: { color: theme.colors.bg, fontWeight: "700", fontSize: 16 },
  link: { marginTop: 14, padding: 8 },
  linkText: { color: theme.colors.textDim, fontWeight: "600" },
});
