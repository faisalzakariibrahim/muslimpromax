import { useEffect, useRef, useState } from "react";
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from "react-native";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import { completeLinkSignIn } from "@/features/auth/useSession";
import { theme } from "@/lib/theme";
import { fonts } from "@/lib/ui";

/** Reads `key` from a URL's query string or #fragment (Supabase uses both). */
function param(url: string, key: string): string | null {
  const parts = [url.split("?")[1]?.split("#")[0], url.split("#")[1]].filter(Boolean) as string[];
  for (const p of parts) {
    const v = new URLSearchParams(p).get(key);
    if (v) return v;
  }
  return null;
}

/**
 * Landing screen for the emailed sign-in link. Exchanges the one-time code
 * for a session, then hands off to the root layout's routing.
 */
export default function AuthCallback() {
  const url = Linking.useLinkingURL();
  const [error, setError] = useState<string | null>(null);
  const done = useRef(false);

  useEffect(() => {
    if (!url || done.current) return;
    const code = param(url, "code");
    const failure = param(url, "error_description") ?? param(url, "error");
    if (!code && !failure) return; // wait for the URL that carries the result
    done.current = true;
    if (failure) {
      setError(
        /expired|invalid/i.test(failure)
          ? "That sign-in link has expired or was already used. Request a new one."
          : failure.replace(/\+/g, " ")
      );
      return;
    }
    completeLinkSignIn(code!)
      .then(() => router.replace("/"))
      .catch((e: any) =>
        setError(
          /verifier/i.test(e?.message ?? "")
            ? "Open the link on the same phone you requested it from, then try again."
            : "That sign-in link has expired or was already used. Request a new one."
        )
      );
  }, [url]);

  return (
    <View style={s.wrap}>
      {error ? (
        <>
          <Text style={s.title}>Couldn't sign you in</Text>
          <Text style={s.body}>{error}</Text>
          <Pressable style={s.btn} onPress={() => router.replace("/auth")} accessibilityRole="button">
            <Text style={s.btnText}>Back to sign in</Text>
          </Pressable>
        </>
      ) : (
        <>
          <ActivityIndicator color={theme.colors.primary} />
          <Text style={s.body}>Signing you in…</Text>
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg, alignItems: "center", justifyContent: "center", padding: 32, gap: 14 },
  title: { fontFamily: fonts.display, fontSize: 26, color: theme.colors.text, textAlign: "center" },
  body: { fontSize: 15, lineHeight: 21, color: theme.colors.textDim, textAlign: "center" },
  btn: { marginTop: 8, backgroundColor: theme.colors.primary, borderRadius: 999, paddingVertical: 14, paddingHorizontal: 28 },
  btnText: { color: theme.colors.bg, fontWeight: "700", fontSize: 16 },
});
