import { useEffect, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { theme } from "@/lib/theme";
import { useTone } from "@/lib/tone";
import { Sheet } from "@/lib/Sheet";
import { Toggle } from "@/lib/ui";
import { GlassButton, GradientButton } from "@/lib/glass";
import { PressableScale, haptic } from "@/lib/motion";
import { hideMember, REPORT_REASONS, reportMember, ReportReason } from "./safety";

export type Member = { id: string; name: string };

/** Hide or report one person in a circle. */
export function MemberSheet({
  circleId,
  member,
  onClose,
  onDone,
}: {
  circleId: string;
  member: Member | null;
  onClose: () => void;
  /** Called after it worked, with what to say and whether they are now hidden. */
  onDone: (message: string, hidden: boolean) => void;
}) {
  const tone = useTone();
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [alsoHide, setAlsoHide] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!member) return;
    setReporting(false);
    setReason(null);
    setNote("");
    setAlsoHide(true);
    setError(null);
  }, [member]);

  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await job();
      haptic("success");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const hide = () =>
    run(async () => {
      await hideMember(member!.id);
      onDone(`${member!.name} is hidden. Undo it in Circle options.`, true);
    });
  const report = () =>
    run(async () => {
      await reportMember(circleId, member!.id, reason!, note);
      // The report is in either way; don't call it a failure if only hiding didn't work.
      const hidden = alsoHide && (await hideMember(member!.id).then(() => true, () => false));
      onDone(alsoHide && !hidden ? "Report sent, but we couldn't hide them. Try Hide." : "Report sent. Thank you for telling us.", hidden);
    });

  return (
    <Sheet visible={!!member} title={reporting ? `Report ${member?.name ?? ""}` : member?.name ?? ""} onClose={onClose}>
      {!reporting ? (
        <>
          <Text style={s.text}>If you hide them, you won't see them or their posts in any circle. They aren't told, and they can still see you.</Text>
          <GlassButton label={busy ? "Hiding…" : "Hide this person"} onPress={hide} disabled={busy} />
          <GlassButton label="Report this person" onPress={() => setReporting(true)} disabled={busy} textStyle={{ color: theme.colors.danger }} />
        </>
      ) : (
        <>
          <Text style={s.text}>What's wrong? They won't know it was you.</Text>
          {REPORT_REASONS.map((r) => {
            const on = reason === r.id;
            return (
              <PressableScale
                key={r.id}
                onPress={() => setReason(r.id)}
                scaleTo={0.98}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={[s.option, on && { borderColor: tone.accent }]}
              >
                <View style={[s.radio, on && { borderColor: tone.accent, borderWidth: 6 }]} />
                <Text style={s.optionText}>{r.label}</Text>
              </PressableScale>
            );
          })}
          <TextInput
            style={s.input}
            placeholder="Anything else we should know? (optional)"
            placeholderTextColor="rgba(245,247,255,0.5)"
            value={note}
            onChangeText={(t) => setNote(t.slice(0, 500))}
            multiline
            accessibilityLabel="More details, optional"
          />
          <View style={s.hideRow}>
            <Text style={[s.text, { flex: 1 }]}>Hide them from me too</Text>
            <Toggle value={alsoHide} onPress={() => setAlsoHide((v) => !v)} accessibilityLabel="Hide them from me too" />
          </View>
          <GradientButton label={busy ? "Sending…" : "Send report"} onPress={report} disabled={busy || !reason} />
        </>
      )}
      {error && (
        <Text style={s.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </Sheet>
  );
}

const s = StyleSheet.create({
  text: { fontSize: 15, lineHeight: 21, color: "rgba(245,247,255,0.82)" },
  option: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: theme.colors.glassBorder, backgroundColor: theme.colors.field },
  optionText: { flex: 1, fontSize: 15, color: theme.colors.text },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: "rgba(245,247,255,0.4)" },
  input: { minHeight: 76, borderRadius: 18, borderWidth: 1, borderColor: theme.colors.glassBorder, backgroundColor: theme.colors.field, padding: 14, fontSize: 15, color: theme.colors.text, textAlignVertical: "top" },
  hideRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 4 },
  error: { fontSize: 14, lineHeight: 20, color: theme.colors.danger },
});
