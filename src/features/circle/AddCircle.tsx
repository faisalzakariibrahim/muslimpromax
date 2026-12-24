import { useState } from "react";
import { StyleSheet, Text, TextInput } from "react-native";
import { theme } from "@/lib/theme";
import { GlassButton, GlassCard, GradientButton } from "@/lib/glass";
import { Appear } from "@/lib/motion";
import { Circle, createCircle, joinByCode } from "./circle";
import { parseInviteCode } from "./invite";

/** Start a circle, or join one with a code. Used for the first circle and for more. */
export function AddCircle({ onAdded }: { onAdded: (c: Circle) => void }) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"create" | "join" | null>(null);
  const [error, setError] = useState<{ in: "create" | "join"; text: string } | null>(null);

  const run = async (kind: "create" | "join", work: () => Promise<Circle>) => {
    setBusy(kind);
    setError(null);
    try {
      const circle = await work();
      setName("");
      setCode("");
      onAdded(circle);
    } catch (e: any) {
      setError({ in: kind, text: e?.message || "Something went wrong. Try again." });
    } finally {
      setBusy(null);
    }
  };

  const create = () => {
    if (!name.trim()) return setError({ in: "create", text: "Give your circle a name first." });
    run("create", () => createCircle(name.trim()));
  };

  const join = () => {
    const parsed = parseInviteCode(code);
    if (!parsed) return setError({ in: "join", text: "That doesn't look like an invite. Enter the 10-character code, or paste the link." });
    run("join", () => joinByCode(parsed));
  };

  const problem = (kind: "create" | "join") =>
    error?.in === kind && (
      <Text style={s.error} accessibilityLiveRegion="polite">
        {error.text}
      </Text>
    );

  return (
    <>
      <Appear i={1}>
        <GlassCard style={s.card}>
          <Text style={s.title}>Join with an invite</Text>
          <TextInput
            style={s.input}
            placeholder="Code or invite link"
            autoCapitalize="characters"
            autoCorrect={false}
            placeholderTextColor="rgba(245,247,255,0.4)"
            value={code}
            onChangeText={setCode}
            onSubmitEditing={join}
            accessibilityLabel="Invite code or link"
          />
          <GlassButton label={busy === "join" ? "Joining…" : "Join circle"} onPress={join} disabled={!!busy} />
          {problem("join")}
        </GlassCard>
      </Appear>
      <Appear i={2}>
        <GlassCard style={s.card}>
          <Text style={s.title}>Start a circle</Text>
          <TextInput
            style={s.input}
            placeholder="Circle name"
            maxLength={60}
            placeholderTextColor="rgba(245,247,255,0.4)"
            value={name}
            onChangeText={setName}
            onSubmitEditing={create}
            accessibilityLabel="Circle name"
          />
          <GradientButton label={busy === "create" ? "Creating…" : "Create circle"} onPress={create} disabled={!!busy} />
          {problem("create")}
        </GlassCard>
      </Appear>
    </>
  );
}

const s = StyleSheet.create({
  card: { gap: 12 },
  title: { fontWeight: "700", color: theme.colors.text, fontSize: 16 },
  input: {
    backgroundColor: "rgba(255,255,255,0.06)",
    color: theme.colors.text,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    padding: 14,
    fontSize: 16,
  },
  error: { fontSize: 14, lineHeight: 19, color: "#FF9B8A" },
});
