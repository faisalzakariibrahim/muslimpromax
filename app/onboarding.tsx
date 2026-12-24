import { useEffect, useState } from "react";
import { useTopPad } from "@/lib/insets";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { router } from "expo-router";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import { theme } from "@/lib/theme";
import { supabase } from "@/lib/supabase";
import { useAppStore } from "@/lib/store";
import { MARKS } from "@/lib/skin";
import { Icon, IconName, fonts } from "@/lib/ui";
import { NightSky } from "@/lib/NightSky";
import { GlassCard, GradientButton } from "@/lib/glass";
import { Appear, Breathe, PressableScale, haptic } from "@/lib/motion";
import Animated, { FadeInRight, FadeOutLeft, ZoomIn, LinearTransition } from "react-native-reanimated";
import { ensureAuthorized } from "@/features/blocking/salahFocus";
import { NoorLantern } from "@/features/companion/NoorLantern";
import ScreenTime from "@modules/screen-time";
import { VoicePicker } from "@/features/notifications/VoiceSettings";
import { ensureVoiceClips } from "@/features/notifications/voice";
import { schedulePrayerNotifications } from "@/features/notifications/prayerNotifications";

type PermKey = "st" | "notif" | "loc";
type PermState = "idle" | "granted" | "declined" | "unavailable";

const PERMS: { key: PermKey; title: string; why: string; icon: IconName; tint: string }[] = [
  {
    key: "st",
    title: "Screen Time",
    why: "Locks apps during salah. Apple never tells us which.",
    icon: "focus",
    tint: theme.colors.primary,
  },
  {
    key: "notif",
    title: "Notifications",
    why: "Prayer-time reminders and a gentle nudge to verify.",
    icon: "bell",
    tint: theme.colors.gold,
  },
  {
    key: "loc",
    title: "Location",
    why: "Accurate prayer times and Qibla. Never shared.",
    icon: "location",
    tint: theme.colors.text,
  },
];

export default function Onboarding() {
  const topPad = useTopPad(78);
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [mark, setMark] = useState(0);
  const [perms, setPerms] = useState<Record<PermKey, PermState>>({ st: "idle", notif: "idle", loc: "idle" });
  const [busy, setBusy] = useState(false);
  const setOnboarded = useAppStore((s) => s.setOnboarded);

  // Reflect anything already granted (e.g. a reinstall) instead of re-asking.
  useEffect(() => {
    (async () => {
      const [n, l] = await Promise.all([
        Notifications.getPermissionsAsync().catch(() => null),
        Location.getForegroundPermissionsAsync().catch(() => null),
      ]);
      setPerms((p) => ({
        // Expo Go, simulators and Android have no Screen Time; say so instead of failing.
        st: !ScreenTime.isSupported()
          ? "unavailable"
          : ScreenTime.authorizationStatus() === "approved"
            ? "granted"
            : p.st,
        notif: n?.granted ? "granted" : p.notif,
        loc: l?.granted ? "granted" : p.loc,
      }));
    })();
  }, []);

  const request = async (key: PermKey) => {
    let ok = false;
    try {
      if (key === "st") ok = await ensureAuthorized();
      if (key === "notif") ok = (await Notifications.requestPermissionsAsync()).granted;
      if (key === "loc") ok = (await Location.requestForegroundPermissionsAsync()).granted;
    } catch {
      ok = false;
    }
    haptic(ok ? "success" : "warning");
    setPerms((p) => ({ ...p, [key]: ok ? "granted" : "declined" }));
  };

  const goPerms = () => {
    if (!name.trim()) {
      haptic("warning");
      return Alert.alert("Add your name", "Add a name your circle will see.");
    }
    setStep(1);
  };

  const finish = async () => {
    setBusy(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      if (u.user) {
        const base = { display_name: name.trim(), onboarded: true };
        let { error } = await supabase
          .from("profiles")
          .update({ ...base, mark_color: MARKS[mark] })
          .eq("id", u.user.id);
        // Older databases without the mark column: save the rest anyway.
        if (error && /mark_color/.test(error.message)) {
          ({ error } = await supabase.from("profiles").update(base).eq("id", u.user.id));
        }
        if (error) throw error;
      }
      setOnboarded(true);
      router.replace("/(tabs)");
      // Prepare the spoken alerts in the background, then reschedule with them.
      ensureVoiceClips()
        .then((ok) => (ok ? schedulePrayerNotifications() : 0))
        .catch(() => {});
    } catch (e: any) {
      Alert.alert("Could not save", e.message);
    } finally {
      setBusy(false);
    }
  };

  const initial = (name.trim() || "Y")[0].toUpperCase();

  /* ------------------------------------------------------------- done */
  if (step === 2) {
    return (
      <View style={[s.wrap, s.doneWrap]}>
        <NightSky mode="night" />
        <Animated.View entering={ZoomIn.springify().damping(14)}>
          <Breathe amount={0.05} period={3600}>
            <NoorLantern state={{ glow: 1 }} size={220} rays />
          </Breathe>
        </Animated.View>
        <Appear i={2}>
          <Text style={s.doneTitle}>
            You're set, <Text style={{ color: theme.colors.gold }}>{name.trim()}</Text>
          </Text>
        </Appear>
        <Appear i={3}>
          <Text style={s.doneSub}>
            Keep your Noor bright: pray on time, scroll less. Start a Prayer Circle with family to stay accountable together.
          </Text>
        </Appear>
        <Appear i={4} style={{ alignSelf: "stretch", marginTop: 24 }}>
          <GradientButton tone="gold" label={busy ? "Saving…" : "Enter MuslimProMax"} onPress={finish} disabled={busy} feedback="success" />
        </Appear>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={s.wrap} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <NightSky mode="welcome" />
      <ScrollView contentContainerStyle={[s.content, { paddingTop: topPad }]} keyboardShouldPersistTaps="handled">
        <View style={s.dots} accessibilityLabel={`Step ${step + 1} of 3`}>
          {[0, 1, 2].map((i) => (
            <Animated.View layout={LinearTransition.springify().damping(16)} key={i} style={[s.dot, i === step && s.dotActive, i < step && s.dotDone]} />
          ))}
        </View>

        {step === 0 && (
          <Animated.View key="name" entering={FadeInRight.duration(380)} exiting={FadeOutLeft.duration(220)} style={s.body}>
            <Text style={s.salam}>السلام عليكم</Text>
            <Animated.View key={mark} entering={ZoomIn.springify().damping(12)} style={[s.preview, { backgroundColor: MARKS[mark], shadowColor: MARKS[mark] }]}>
              <Text style={s.previewText}>{initial}</Text>
            </Animated.View>
            <Text style={s.h1}>What should your circle call you?</Text>
            <TextInput
              style={s.input}
              placeholder="Your name"
              placeholderTextColor="rgba(245,247,255,0.4)"
              value={name}
              onChangeText={(t) => setName(t.slice(0, 18))}
              autoComplete="given-name"
              textContentType="givenName"
              returnKeyType="next"
              onSubmitEditing={goPerms}
              accessibilityLabel="Your name"
            />
            <Text style={s.label}>Pick your mark</Text>
            <View style={s.marks}>
              {MARKS.map((c, i) => (
                <PressableScale
                  key={c}
                  onPress={() => setMark(i)}
                  scaleTo={0.88}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: i === mark }}
                  accessibilityLabel={`Mark color ${i + 1}`}
                  style={[s.markRing, i === mark && { borderColor: c }]}
                >
                  <View style={[s.mark, { backgroundColor: c }]} />
                </PressableScale>
              ))}
            </View>
            <Text style={s.label}>Who should call you to prayer?</Text>
            <VoicePicker />
            <Text style={s.fine}>Your alerts will say: “As-salamu alaykum, {name.trim() || "…"}. It's time for Dhuhr.”</Text>
          </Animated.View>
        )}

        {step === 1 && (
          <Animated.View key="perms" entering={FadeInRight.duration(380)} style={[s.body, { gap: 12 }]}>
            <Text style={s.h1}>Three quick permissions</Text>
            <Text style={s.p}>We ask only for what each feature needs, and explain why first.</Text>
            {PERMS.map((p, idx) => {
              const st = perms[p.key];
              const granted = st === "granted";
              const unavailable = st === "unavailable";
              return (
                <Appear key={p.key} i={idx + 1}>
                <GlassCard style={[s.perm, granted && { borderColor: "rgba(61,220,151,0.45)" }]} radius={22}>
                  <View style={[s.permIcon, { backgroundColor: String(p.tint) + "1F" }]}>
                    <Icon name={p.icon} color={p.tint} size={20} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.permTitle}>{p.title}</Text>
                    <Text style={s.permWhy}>
                      {unavailable ? "Turns on in the installed iPhone app. Everything else works now." : p.why}
                    </Text>
                  </View>
                  <PressableScale
                    onPress={() => request(p.key)}
                    disabled={granted || unavailable}
                    accessibilityRole="button"
                    accessibilityLabel={
                      granted ? `${p.title} allowed` : unavailable ? `${p.title} available later` : `Allow ${p.title}`
                    }
                    style={[
                      s.allow,
                      { backgroundColor: granted ? theme.colors.primary : theme.colors.surface2 },
                      unavailable && { opacity: 0.55 },
                    ]}
                  >
                    {granted ? (
                      <Animated.Text entering={ZoomIn.springify().damping(10)} style={[s.allowText, { color: theme.colors.bg }]}>
                        ✓
                      </Animated.Text>
                    ) : (
                      <Text style={[s.allowText, { color: theme.colors.text }]}>
                        {unavailable ? "Later" : st === "declined" ? "Retry" : "Allow"}
                      </Text>
                    )}
                  </PressableScale>
                </GlassCard>
                </Appear>
              );
            })}
            <Text style={s.fine}>You can change any of these later in Settings.</Text>
          </Animated.View>
        )}

        <GradientButton label="Continue" onPress={step === 0 ? goPerms : () => setStep(2)} style={{ marginTop: 24 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  content: { flexGrow: 1, paddingTop: 78, paddingHorizontal: 26, paddingBottom: 40 },
  body: { flex: 1, gap: 14, marginTop: 30 },
  dots: { flexDirection: "row", gap: 8, justifyContent: "center" },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.colors.surface2 },
  dotActive: { width: 26, backgroundColor: theme.colors.primary },
  dotDone: { backgroundColor: "rgba(61,220,151,0.5)" },
  preview: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    shadowOpacity: 0.7,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 0 },
  },
  previewText: { color: theme.colors.bg, fontWeight: "800", fontSize: 34 },
  markRing: { width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderColor: "transparent", padding: 4 },

  salam: { fontSize: 30, color: theme.colors.gold, textAlign: "center" },
  h1: { fontFamily: fonts.display, fontSize: 32, lineHeight: 36, color: theme.colors.text, textAlign: "center" },
  p: { fontSize: 15, lineHeight: 21, color: "rgba(245,247,255,0.7)", textAlign: "center" },
  label: { fontSize: 14, color: "rgba(245,247,255,0.7)", textAlign: "center", marginTop: 12 },
  fine: { fontSize: 12, color: "rgba(245,247,255,0.55)", textAlign: "center", marginTop: 4 },
  input: {
    backgroundColor: "rgba(255,255,255,0.07)",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
    padding: 17,
    fontSize: 18,
    textAlign: "center",
    color: theme.colors.text,
    marginTop: 10,
  },

  marks: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" },
  mark: { flex: 1, borderRadius: 21 },

  perm: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
  },
  permIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  permTitle: { fontWeight: "700", color: theme.colors.text, fontSize: 15 },
  permWhy: { fontSize: 12, lineHeight: 16, color: "rgba(245,247,255,0.68)" },
  allow: { borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14, minWidth: 44, alignItems: "center" },
  allowText: { fontWeight: "700", fontSize: 14 },

  btn: { backgroundColor: theme.colors.primary, borderRadius: 999, padding: 17, alignItems: "center", marginTop: 24 },
  btnText: { color: theme.colors.bg, fontWeight: "700", fontSize: 17 },
  disabled: { opacity: 0.6 },
  pressed: { transform: [{ scale: 0.98 }] },

  doneWrap: { alignItems: "center", justifyContent: "center", paddingHorizontal: 28, paddingBottom: 40, gap: 10 },
  doneTitle: { fontFamily: fonts.display, fontSize: 34, color: theme.colors.text, textAlign: "center", marginTop: 10 },
  doneSub: { fontSize: 15, lineHeight: 22, color: "rgba(245,247,255,0.75)", textAlign: "center", maxWidth: 300 },
  doneBtn: { paddingHorizontal: 40, marginTop: 24 },
});
