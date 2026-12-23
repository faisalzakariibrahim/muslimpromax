import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Platform, StyleSheet, Text, View } from "react-native";
import Constants from "expo-constants";
import { theme } from "@/lib/theme";
import { AccentText, Icon } from "@/lib/ui";
import { PressableScale, haptic } from "@/lib/motion";
import { AlertSound, VoiceGender, getNotificationPrefs, setNotificationPrefs } from "./prefs";
import { VOICE_INFO, ensureVoiceClips, previewSample, previewVoice, voiceStatus, VoiceStatus } from "./voice";
import { WebAlerts } from "./WebAlerts";
import { schedulePrayerNotifications } from "./prayerNotifications";

/** Expo Go can't play custom notification sounds. */
const inExpoGo = Constants.executionEnvironment === "storeClient";

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string; disabled?: boolean; tag?: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <View style={s.seg} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <PressableScale
            key={o.value}
            onPress={() => !o.disabled && onChange(o.value)}
            disabled={o.disabled}
            scaleTo={0.94}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, disabled: o.disabled }}
            accessibilityLabel={o.tag ? `${o.label}, ${o.tag}` : o.label}
            outerStyle={{ flex: 1 }}
            style={[s.segItem, on && s.segOn]}
          >
            <Text style={[s.segText, on && s.segTextOn]}>{o.label}</Text>
            {o.tag ? <Text style={s.segTag}>{o.tag}</Text> : null}
          </PressableScale>
        );
      })}
    </View>
  );
}

/**
 * Male/female voice choice with a play button. In settings, ▶ says the
 * person's own name. During setup (`sample`) there is no name saved yet, so it
 * plays the voice's general sample.
 */
export function VoicePicker({ onChange, sample }: { onChange?: (v: VoiceGender) => Promise<void>; sample?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const hear = async (v: VoiceGender) => {
    if (sample) return void previewSample(v).catch(() => {});
    setBusy(true);
    setFailed(null);
    await previewVoice().catch((e: any) => setFailed(e?.message ?? "Couldn't play your voice. Try again."));
    setBusy(false);
  };
  const [voice, setVoice] = useState<VoiceGender>("male");
  useEffect(() => {
    getNotificationPrefs().then((p) => setVoice(p.voice));
  }, []);
  const pick = async (v: VoiceGender) => {
    setVoice(v);
    await setNotificationPrefs({ voice: v });
    await onChange?.(v);
    await hear(v);
  };
  return (
    <View style={{ gap: 8 }}>
    <View style={s.pickRow}>
      <View style={{ flex: 1 }}>
        <Segmented
          value={voice}
          onChange={pick}
          options={[
            { value: "male", label: `${VOICE_INFO.male.name} · male` },
            { value: "female", label: `${VOICE_INFO.female.name} · female` },
          ]}
        />
      </View>
      <PressableScale
        onPress={() => hear(voice)}
        disabled={busy}
        feedback="light"
        scaleTo={0.88}
        accessibilityRole="button"
        accessibilityLabel={sample ? `Play ${VOICE_INFO[voice].name}'s voice` : "Hear your greeting"}
        style={s.play}
      >
        {busy ? <ActivityIndicator size="small" color={theme.colors.gold} /> : <Text style={s.playText}>▶</Text>}
      </PressableScale>
    </View>
    {failed && <Text style={[s.note, { flex: 0, color: theme.colors.danger }]}>{failed}</Text>}
    </View>
  );
}

/** The "Prayer alert" settings: Voice / Adhan / Chime, voice choice, status. */
export function VoiceSettings() {
  const [sound, setSound] = useState<AlertSound>("voice");
  const [status, setStatus] = useState<VoiceStatus | "working">("missing");
  const [error, setError] = useState<string | null>(null);

  const prepare = useCallback(async () => {
    setError(null);
    setStatus("working");
    try {
      await ensureVoiceClips();
      haptic("success");
      await schedulePrayerNotifications().catch(() => {});
    } catch (e: any) {
      setError(e?.message ?? "Couldn't prepare your prayer voice.");
    }
    setStatus(await voiceStatus().catch(() => "missing" as const));
  }, []);

  // Someone who chose their name shouldn't have to press anything to get it.
  useEffect(() => {
    (async () => {
      const p = await getNotificationPrefs();
      setSound(p.alertSound);
      const now = await voiceStatus().catch(() => "missing" as const);
      setStatus(now);
      if (p.alertSound === "voice" && now === "missing") await prepare();
    })();
  }, [prepare]);

  const pickSound = async (v: AlertSound) => {
    setSound(v);
    await setNotificationPrefs({ alertSound: v });
    if (v === "voice" && (await voiceStatus()) === "missing") await prepare();
    else await schedulePrayerNotifications().catch(() => {});
  };

  let note = "";
  if (sound === "voice") {
    if (status === "unsupported") note = "This browser can't keep your spoken greeting.";
    else if (status === "working") note = "Preparing your voice…";
    else if (status === "ready")
      note = inExpoGo
        ? "Ready. While the app is open it greets you by name, then plays the adhan. When it's closed, Expo Go can only chime."
        : Platform.OS === "web"
          ? "Ready. While the app is open it greets you by name, then plays the adhan."
          : "Ready. Your alerts greet you by name, then play the adhan.";
    else note = "Not prepared yet.";
  } else if (sound === "chime") note = "Your phone's usual alert sound.";
  else if (sound === "adhan")
    note = Platform.OS === "web"
      ? "While the app is open it plays the full adhan. Choose reciters in Prayer times & adhan."
      : inExpoGo
      ? "The adhan plays in the installed app (Expo Go uses a chime). Choose reciters and prayers in Prayer times & adhan."
      : "Plays the opening of the adhan; tap the alert for the full adhan. Choose reciters in Prayer times & adhan.";

  return (
    <View style={{ gap: 12 }}>
      <Segmented
        value={sound}
        onChange={pickSound}
        options={[
          { value: "voice", label: "Name + adhan" },
          { value: "adhan", label: "Adhan" },
          { value: "chime", label: "Chime" },
        ]}
      />
      {sound === "voice" && status !== "unsupported" && <VoicePicker onChange={() => prepare()} />}
      <View style={s.statusRow}>
        {status === "working" && <ActivityIndicator size="small" color={theme.colors.gold} />}
        {status === "ready" && sound === "voice" && <Icon name="sparkle" size={14} color={theme.colors.primary} strokeWidth={2} />}
        <Text style={[s.note, error && { color: theme.colors.danger }]}>{error ?? note}</Text>
      </View>
      {sound === "voice" && (status === "missing" || error) && status !== "working" && (
        <PressableScale onPress={prepare} accessibilityRole="button" style={s.retry}>
          <AccentText style={s.retryText}>{error ? "Try again" : "Prepare my voice"}</AccentText>
        </PressableScale>
      )}
      <WebAlerts />
    </View>
  );
}

const s = StyleSheet.create({
  seg: { flexDirection: "row", padding: 3, gap: 3, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.07)" },
  segItem: { alignItems: "center", justifyContent: "center", paddingVertical: 9, borderRadius: 11 },
  segOn: { backgroundColor: "rgba(255,255,255,0.16)" },
  segText: { color: "rgba(245,247,255,0.65)", fontWeight: "700", fontSize: 13.5 },
  segTextOn: { color: theme.colors.text },
  segTag: { color: theme.colors.gold, fontSize: 9.5, fontWeight: "800", letterSpacing: 0.8, marginTop: 1 },
  pickRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  play: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(244,205,126,0.14)",
    borderWidth: 1,
    borderColor: "rgba(244,205,126,0.45)",
  },
  playText: { color: theme.colors.gold, fontSize: 15, marginLeft: 2 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  note: { flex: 1, color: "rgba(245,247,255,0.65)", fontSize: 12.5, lineHeight: 17 },
  retry: { alignSelf: "flex-start", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: theme.colors.surface2 },
  retryText: { fontWeight: "700", fontSize: 13 },
});
