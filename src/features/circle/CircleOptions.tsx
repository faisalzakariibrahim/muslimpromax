import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { theme } from "@/lib/theme";
import { Sheet } from "@/lib/Sheet";
import { GlassButton } from "@/lib/glass";
import { haptic } from "@/lib/motion";
import type { Circle } from "./circle";
import type { Member } from "./MemberSheet";
import { leaveCircle, leaveNote, unhideMember } from "./safety";

/** People you've hidden here, and leaving the circle. */
export function CircleOptions({
  circle,
  mine,
  others,
  hidden,
  visible,
  onClose,
  onUnhide,
  onLeft,
}: {
  circle: Circle;
  /** I own this circle. */
  mine: boolean;
  /** How many other people are in it. */
  others: number;
  hidden: Member[];
  visible: boolean;
  onClose: () => void;
  onUnhide: (id: string) => void;
  onLeft: () => void;
}) {
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setLeaving(false);
    setError(null);
    onClose();
  };
  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await job();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} title={leaving ? `Leave ${circle.name}?` : "Circle options"} onClose={close}>
      {leaving ? (
        <>
          <Text style={s.text}>{leaveNote({ mine, others })}</Text>
          <GlassButton
            label={busy ? "Leaving…" : "Leave circle"}
            disabled={busy}
            textStyle={{ color: theme.colors.danger, fontWeight: "700" }}
            onPress={() =>
              run(async () => {
                haptic("warning");
                await leaveCircle(circle.id);
                setLeaving(false);
                onLeft();
              })
            }
          />
          <GlassButton label="Stay" onPress={() => setLeaving(false)} disabled={busy} />
        </>
      ) : (
        <>
          {hidden.map((m) => (
            <View key={m.id} style={s.row}>
              <Text style={[s.text, { flex: 1 }]} numberOfLines={1}>
                {m.name} is hidden
              </Text>
              <GlassButton
                label="Show"
                accessibilityLabel={`Show ${m.name} again`}
                disabled={busy}
                textStyle={{ fontSize: 14 }}
                onPress={() =>
                  run(async () => {
                    await unhideMember(m.id);
                    onUnhide(m.id);
                  })
                }
              />
            </View>
          ))}
          {!hidden.length && <Text style={s.text}>To hide or report someone, tap the dots beside their name.</Text>}
          <GlassButton label="Leave this circle" onPress={() => setLeaving(true)} disabled={busy} textStyle={{ color: theme.colors.danger }} />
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
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  error: { fontSize: 14, lineHeight: 20, color: theme.colors.danger },
});
