import { useEffect, useState } from "react";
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
import { Icon, IconName, SkyGradient, TilePattern, fonts } from "@/lib/ui";
import { ensureAuthorized } from "@/features/blocking/salahFocus";
import { NoorLantern } from "@/features/companion/NoorLantern";
import ScreenTime from "@modules/screen-time";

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

const DONE_SKY = [
  { offset: 0, color: "#2A3B2A" },
  { offset: 0.7, color: theme.colors.bg },
  { offset: 1, color: theme.colors.bg },
];

export default function Onboarding() {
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
    setPerms((p) => ({ ...p, [key]: ok ? "granted" : "declined" }));
  };

  const goPerms = () => {
    if (!name.trim()) return Alert.alert("Add your name", "Add a name your circle will see.");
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
        <SkyGradient stops={DONE_SKY} style={StyleSheet.absoluteFill} />
        <TilePattern opacity={0.08} />
        <NoorLantern state={{ glow: 1 }} size={200} rays />
        <Text style={s.doneTitle}>You're set, {name.trim()}</Text>
        <Text style={s.doneSub}>
          Keep your Noor bright: pray on time, scroll less. Start a Prayer Circle with family to stay
          accountable together.
        </Text>
        <Pressable
          style={({ pressed }) => [s.btn, s.doneBtn, busy && s.disabled, pressed && s.pressed]}
          onPress={finish}
          disabled={busy}
          accessibilityRole="button"
        >
          <Text style={s.btnText}>{busy ? "Saving…" : "Enter MuslimProMax"}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={s.wrap} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <View style={s.dots} accessibilityLabel={`Step ${step + 1} of 3`}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={[s.dot, i === step && s.dotActive]} />
          ))}
        </View>

        {step === 0 && (
          <View style={s.body}>
            <Text style={s.salam}>السلام عليكم</Text>
            <Text style={s.h1}>What should your circle call you?</Text>
            <TextInput
              style={s.input}
              placeholder="Your name"
              placeholderTextColor="rgba(242,246,244,0.4)"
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
                <Pressable
                  key={c}
                  onPress={() => setMark(i)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: i === mark }}
                  accessibilityLabel={`Mark color ${i + 1}`}
                  style={[s.mark, { backgroundColor: c }, i === mark && s.markOn]}
                >
                  <Text style={s.markText}>{initial}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {step === 1 && (
          <View style={[s.body, { gap: 12 }]}>
            <Text style={s.h1}>Three quick permissions</Text>
            <Text style={s.p}>We ask only for what each feature needs, and explain why first.</Text>
            {PERMS.map((p) => {
              const st = perms[p.key];
              const granted = st === "granted";
              const unavailable = st === "unavailable";
              return (
                <View key={p.key} style={s.perm}>
                  <View style={s.permIcon}>
                    <Icon name={p.icon} color={p.tint} size={20} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.permTitle}>{p.title}</Text>
                    <Text style={s.permWhy}>
                      {unavailable ? "Turns on in the installed iPhone app. Everything else works now." : p.why}
                    </Text>
                  </View>
                  <Pressable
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
                    <Text style={[s.allowText, { color: granted ? theme.colors.bg : theme.colors.text }]}>
                      {granted ? "✓" : unavailable ? "Later" : st === "declined" ? "Retry" : "Allow"}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
            <Text style={s.fine}>You can change any of these later in Settings.</Text>
          </View>
        )}

        <Pressable
          style={({ pressed }) => [s.btn, pressed && s.pressed]}
          onPress={step === 0 ? goPerms : () => setStep(2)}
          accessibilityRole="button"
        >
          <Text style={s.btnText}>Continue</Text>
        </Pressable>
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
  dotActive: { width: 22, backgroundColor: theme.colors.primary },

  salam: { fontSize: 30, color: theme.colors.gold, textAlign: "center" },
  h1: { fontFamily: fonts.display, fontSize: 32, lineHeight: 36, color: theme.colors.text, textAlign: "center" },
  p: { fontSize: 15, lineHeight: 21, color: "rgba(242,246,244,0.7)", textAlign: "center" },
  label: { fontSize: 14, color: "rgba(242,246,244,0.7)", textAlign: "center", marginTop: 12 },
  fine: { fontSize: 12, color: "rgba(242,246,244,0.55)", textAlign: "center", marginTop: 4 },
  input: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.surface2,
    padding: 16,
    fontSize: 17,
    color: theme.colors.text,
    marginTop: 10,
  },

  marks: { flexDirection: "row", flexWrap: "wrap", gap: 12, justifyContent: "center" },
  mark: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  markOn: { borderWidth: 3, borderColor: theme.colors.primary },
  markText: { color: theme.colors.bg, fontWeight: "800", fontSize: 18 },

  perm: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: theme.colors.surface,
    borderRadius: 20,
    padding: 14,
  },
  permIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: theme.colors.surface2,
    alignItems: "center",
    justifyContent: "center",
  },
  permTitle: { fontWeight: "700", color: theme.colors.text, fontSize: 15 },
  permWhy: { fontSize: 12, lineHeight: 16, color: "rgba(242,246,244,0.68)" },
  allow: { borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14, minWidth: 44, alignItems: "center" },
  allowText: { fontWeight: "700", fontSize: 14 },

  btn: { backgroundColor: theme.colors.primary, borderRadius: 999, padding: 17, alignItems: "center", marginTop: 24 },
  btnText: { color: theme.colors.bg, fontWeight: "700", fontSize: 17 },
  disabled: { opacity: 0.6 },
  pressed: { transform: [{ scale: 0.98 }] },

  doneWrap: { alignItems: "center", justifyContent: "center", paddingHorizontal: 28, paddingBottom: 40, gap: 10 },
  doneTitle: { fontFamily: fonts.display, fontSize: 34, color: theme.colors.text, textAlign: "center", marginTop: 10 },
  doneSub: { fontSize: 15, lineHeight: 22, color: "rgba(242,246,244,0.75)", textAlign: "center", maxWidth: 300 },
  doneBtn: { paddingHorizontal: 40, marginTop: 24 },
});
