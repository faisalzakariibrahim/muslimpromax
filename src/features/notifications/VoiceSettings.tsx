import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Platform, StyleSheet, Text, View } from "react-native";
import Constants from "expo-constants";
import { theme } from "@/lib/theme";
import { Icon } from "@/lib/ui";
import { PressableScale, haptic } from "@/lib/motion";
import { AlertSound, VoiceGender, getNotificationPrefs, setNotificationPrefs } from "./prefs";
import { VOICE_INFO, ensureVoiceClips, previewVoice, voiceStatus, VoiceStatus } from "./voice";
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

/** Male/female voice choice with a play button. Used in onboarding and settings. */
export function VoicePicker({ onChange }: { onChange?: (v: VoiceGender) => void }) {
  const [voice, setVoice] = useState<VoiceGender>("male");
  useEffect(() => {
    getNotificationPrefs().then((p) => setVoice(p.voice));
  }, []);
  const pick = async (v: VoiceGender) => {
    setVoice(v);
    await setNotificationPrefs({ voice: v });
    onChange?.(v);
    previewVoice(v).catch(() => {});
  };
  return (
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
        onPress={() => previewVoice(voice).catch(() => {})}
        feedback="light"
        scaleTo={0.88}
        accessibilityRole="button"
        accessibilityLabel={`Play ${VOICE_INFO[voice].name}'s voice`}
        style={s.play}
      >
        <Text style={s.playText}>▶</Text>
      </PressableScale>
    </View>
  );
}

/** The "Prayer alert" settings: Voice / Adhan / Chime, voice choice, status. */
export function VoiceSettings() {
  const [sound, setSound] = useState<AlertSound>("voice");
  const [status, setStatus] = useState<VoiceStatus | "working">("missing");
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const p = await getNotificationPrefs();
    setSound(p.alertSound);
    setStatus(await voiceStatus().catch(() => "missing" as const));
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const prepare = async () => {
    setError(null);
    setStatus("working");
    try {
      await ensureVoiceClips(true);
      haptic("success");
      await schedulePrayerNotifications().catch(() => {});
    } catch (e: any) {
      setError(e?.message ?? "Couldn't prepare your prayer voice.");
    }
    setStatus(await voiceStatus().catch(() => "missing" as const));
  };

  const pickSound = async (v: AlertSound) => {
    setSound(v);
    await setNotificationPrefs({ alertSound: v });
    if (v === "voice" && (await voiceStatus()) === "missing") await prepare();
    else await schedulePrayerNotifications().catch(() => {});
  };

  let note = "";
  if (sound === "voice") {
    if (status === "unsupported") note = "Spoken alerts are available on iPhone.";
    else if (status === "working") note = "Preparing your voice…";
    else if (status === "ready")
      note = inExpoGo
        ? "Ready. Expo Go plays a chime for alerts; your voice plays in the installed app. Tap ▶ to hear it."
        : "Ready. Your alerts will greet you by name.";
    else note = "Not prepared yet.";
  } else if (sound === "chime") note = "The standard iPhone alert sound.";
  else if (sound === "adhan")
    note = inExpoGo
      ? "The adhan plays in the installed app (Expo Go uses a chime). Choose reciters and prayers in Prayer times & adhan."
      : "Plays the opening of the adhan; tap the alert for the full adhan. Choose reciters in Prayer times & adhan.";

  return (
    <View style={{ gap: 12 }}>
      <Segmented
        value={sound}
        onChange={pickSound}
        options={[
          { value: "voice", label: "Voice" },
          { value: "adhan", label: "Adhan" },
          { value: "chime", label: "Chime" },
        ]}
      />
      {sound === "voice" && Platform.OS !== "web" && <VoicePicker onChange={() => prepare()} />}
      <View style={s.statusRow}>
        {status === "working" && <ActivityIndicator size="small" color={theme.colors.gold} />}
        {status === "ready" && sound === "voice" && <Icon name="sparkle" size={14} color={theme.colors.primary} strokeWidth={2} />}
        <Text style={[s.note, error && { color: theme.colors.danger }]}>{error ?? note}</Text>
      </View>
      {sound === "voice" && (status === "missing" || error) && status !== "working" && (
        <PressableScale onPress={prepare} accessibilityRole="button" style={s.retry}>
          <Text style={s.retryText}>{error ? "Try again" : "Prepare my voice"}</Text>
        </PressableScale>
      )}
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
  retry: { alignSelf: "flex-start", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: "rgba(61,220,151,0.14)" },
  retryText: { color: theme.colors.primary, fontWeight: "700", fontSize: 13 },
});
