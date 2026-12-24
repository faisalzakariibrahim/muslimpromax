import { useEffect, useState } from "react";
import { StyleSheet, Text } from "react-native";
import { theme } from "./theme";
import { Sheet } from "./Sheet";
import { GlassButton } from "./glass";
import { haptic } from "./motion";

/** Asks before something that's hard to undo. Works on the web too, where Alert.alert does nothing. */
export function ConfirmSheet({
  visible,
  title,
  body,
  action,
  busyLabel,
  onConfirm,
  onClose,
}: {
  visible: boolean;
  title: string;
  body: string;
  /** The button says what will happen, e.g. "Sign out". */
  action: string;
  busyLabel: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (visible) setError(null);
  }, [visible]);

  const run = async () => {
    haptic("warning");
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
    } catch (e: any) {
      setError(e?.message ?? "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} title={title} onClose={busy ? () => {} : onClose}>
      <Text style={s.body}>{body}</Text>
      {error && (
        <Text style={s.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
      <GlassButton label={busy ? busyLabel : action} onPress={run} disabled={busy} textStyle={{ color: theme.colors.danger, fontWeight: "700" }} />
      <GlassButton label="Cancel" onPress={onClose} disabled={busy} />
    </Sheet>
  );
}

const s = StyleSheet.create({
  body: { fontSize: 15, lineHeight: 22, color: "rgba(245,247,255,0.86)", marginBottom: 4 },
  error: { fontSize: 14, lineHeight: 20, color: theme.colors.danger },
});
