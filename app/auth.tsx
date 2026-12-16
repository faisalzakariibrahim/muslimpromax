import { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import {
  signInWithApple,
  appleSignInAvailable,
  signInWithEmail,
  verifyOtp,
} from "@/features/auth/useSession";
import { theme } from "@/lib/theme";
import { WELCOME_SKY } from "@/lib/skin";
import { SkyGradient, TilePattern, fonts } from "@/lib/ui";
import { NoorLantern } from "@/features/companion/NoorLantern";

/** Plain-language versions of Supabase auth errors. */
function authMessage(e: any): string {
  const code = e?.code ?? "";
  const msg: string = e?.message ?? "";
  if (code === "over_email_send_rate_limit" || e?.status === 429 || /rate limit|after \d+ seconds/i.test(msg))
    return "Too many emails just now. Wait a minute, then try again.";
  if (code === "otp_expired" || /expired|invalid/i.test(msg))
    return "That code didn't work. It may have expired, or a newer one was sent. Request a fresh code and use the latest email.";
  if (/network|fetch/i.test(msg)) return "Can't reach the server. Check your connection and try again.";
  return msg || "Something went wrong. Try again.";
}

export default function Auth() {
  const [apple, setApple] = useState(false);
  const [useEmail, setUseEmail] = useState(false);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    appleSignInAvailable().then(setApple);
  }, []);

  // Supabase allows one email per address per minute; count down to resend.
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const doApple = async () => {
    try {
      await signInWithApple();
    } catch (e: any) {
      if (e.code !== "ERR_REQUEST_CANCELED") setError(e.message || "Apple sign-in failed. Try again.");
    }
  };
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithEmail(email.trim());
      setSent(true);
      setCode("");
      setCooldown(60);
    } catch (e: any) {
      setError(authMessage(e));
      const wait = /after (\d+) seconds/.exec(e?.message ?? "");
      if (wait) setCooldown(Number(wait[1]));
    } finally {
      setBusy(false);
    }
  };
  const verify = async () => {
    setBusy(true);
    setError(null);
    try {
      await verifyOtp(email.trim(), code);
    } catch (e: any) {
      setError(authMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={s.wrap} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <SkyGradient stops={WELCOME_SKY} style={StyleSheet.absoluteFill} />
      <TilePattern opacity={0.12} />

      <View style={s.top}>
        <NoorLantern state={{ glow: 0.85 }} size={170} />
        <Text style={s.brand}>MuslimProMax</Text>
      </View>

      <View style={s.bottom}>
        {!useEmail && (
          <>
            <Text style={s.tagline}>Pray on time. Scroll less. Keep your light.</Text>
            <Text style={s.sub}>Apps pause when it's time for salah. Your circle keeps you going.</Text>
          </>
        )}

        <View style={s.actions}>
          {!useEmail ? (
            <>
              {apple && (
                <AppleAuthentication.AppleAuthenticationButton
                  buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
                  buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
                  cornerRadius={999}
                  style={s.apple}
                  onPress={doApple}
                />
              )}
              <Pressable
                style={({ pressed }) => [apple ? s.glassBtn : s.whiteBtn, pressed && s.pressed]}
                onPress={() => {
                  setError(null);
                  setUseEmail(true);
                }}
                accessibilityRole="button"
              >
                <Text style={apple ? s.glassText : s.whiteText}>Continue with email</Text>
              </Pressable>
              {error && <Text style={s.error} accessibilityLiveRegion="polite">{error}</Text>}
            </>
          ) : !sent ? (
            <>
              <Text style={s.formTitle}>Sign in with email</Text>
              <Text style={s.formSub}>We'll email you a sign-in link. No password, ever.</Text>
              <TextInput
                style={s.input}
                placeholder="you@email.com"
                placeholderTextColor="rgba(242,246,244,0.4)"
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                textContentType="emailAddress"
                value={email}
                onChangeText={setEmail}
                accessibilityLabel="Email address"
              />
              <Pressable
                style={({ pressed }) => [s.greenBtn, (busy || !email || cooldown > 0) && s.disabled, pressed && s.pressed]}
                onPress={send}
                disabled={busy || !email || cooldown > 0}
                accessibilityRole="button"
              >
                <Text style={s.greenText}>{busy ? "Sending…" : cooldown > 0 ? `Send code (${cooldown}s)` : "Send code"}</Text>
              </Pressable>
              {error && <Text style={s.error} accessibilityLiveRegion="polite">{error}</Text>}
              <Pressable style={s.link} onPress={() => setUseEmail(false)} accessibilityRole="button">
                <Text style={s.linkText}>Back</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={s.formTitle}>Check your email</Text>
              <Text style={s.formSub}>
                Open the email we sent to {email.trim()} on this phone and tap the sign-in link. If the email shows a code instead,
                enter it here.
              </Text>
              <TextInput
                style={[s.input, s.codeInput]}
                placeholder="Code"
                placeholderTextColor="rgba(242,246,244,0.3)"
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                maxLength={10}
                value={code}
                onChangeText={(t) => setCode(t.replace(/\D/g, ""))}
                onSubmitEditing={() => code.length >= 6 && verify()}
                accessibilityLabel="Sign-in code"
              />
              <Pressable
                style={({ pressed }) => [s.greenBtn, (busy || code.length < 6) && s.disabled, pressed && s.pressed]}
                onPress={verify}
                disabled={busy || code.length < 6}
                accessibilityRole="button"
              >
                <Text style={s.greenText}>{busy ? "Checking…" : "Verify"}</Text>
              </Pressable>
              {error && <Text style={s.error} accessibilityLiveRegion="polite">{error}</Text>}
              <Pressable
                style={s.link}
                onPress={send}
                disabled={busy || cooldown > 0}
                accessibilityRole="button"
              >
                <Text style={[s.linkText, cooldown > 0 && { opacity: 0.5 }]}>
                  {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
                </Text>
              </Pressable>
              <Pressable
                style={s.link}
                onPress={() => {
                  setSent(false);
                  setCode("");
                  setError(null);
                }}
                accessibilityRole="button"
              >
                <Text style={s.linkText}>Use a different email</Text>
              </Pressable>
            </>
          )}
        </View>

        <Text style={s.legal}>Passwordless. Your blocked apps stay private, even from us.</Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  top: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 54, gap: 4 },
  brand: {
    fontSize: 12,
    letterSpacing: 3,
    textTransform: "uppercase",
    color: "rgba(242,246,244,0.8)",
    marginTop: 8,
  },
  bottom: { paddingHorizontal: 28, paddingBottom: 40, gap: 14 },
  tagline: { fontFamily: fonts.display, fontSize: 40, lineHeight: 44, color: theme.colors.text },
  sub: { fontSize: 16, lineHeight: 23, color: "rgba(242,246,244,0.8)" },
  actions: { gap: 10, marginTop: 10 },
  apple: { width: "100%", height: 54 },
  whiteBtn: { backgroundColor: "#FFFFFF", borderRadius: 999, padding: 17, alignItems: "center" },
  whiteText: { color: "#000", fontWeight: "600", fontSize: 17 },
  glassBtn: {
    backgroundColor: "rgba(242,246,244,0.12)",
    borderWidth: 1,
    borderColor: "rgba(242,246,244,0.2)",
    borderRadius: 999,
    padding: 16,
    alignItems: "center",
  },
  glassText: { color: theme.colors.text, fontWeight: "600", fontSize: 16 },
  greenBtn: { backgroundColor: theme.colors.primary, borderRadius: 999, padding: 17, alignItems: "center" },
  greenText: { color: theme.colors.bg, fontWeight: "700", fontSize: 17 },
  disabled: { opacity: 0.5 },
  pressed: { transform: [{ scale: 0.98 }] },
  formTitle: { fontFamily: fonts.display, fontSize: 30, color: theme.colors.text },
  formSub: { fontSize: 15, color: "rgba(242,246,244,0.75)", marginBottom: 4 },
  input: {
    backgroundColor: "rgba(16,33,27,0.85)",
    color: theme.colors.text,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.surface2,
    padding: 16,
    fontSize: 17,
  },
  codeInput: { fontSize: 26, letterSpacing: 10, textAlign: "center", fontVariant: ["tabular-nums"] },
  link: { padding: 8, alignItems: "center" },
  linkText: { color: "rgba(242,246,244,0.8)", fontWeight: "600" },
  error: { color: "#F4A08C", fontSize: 14, lineHeight: 19, textAlign: "center" },
  legal: { fontSize: 12, textAlign: "center", color: "rgba(242,246,244,0.6)" },
});
