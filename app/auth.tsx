import { useEffect, useRef, useState } from "react";
import { useTopPad } from "@/lib/insets";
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
import { fonts } from "@/lib/ui";
import { NightSky } from "@/lib/NightSky";
import { GlassButton, GradientButton } from "@/lib/glass";
import { Appear, Breathe, haptic } from "@/lib/motion";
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
  const topPad = useTopPad(54);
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
      <NightSky mode="welcome" />

      <View style={[s.top, { paddingTop: topPad }]}>
        <Appear i={0} style={{ alignItems: "center" }}>
          <Breathe amount={0.05} period={4000}>
            <NoorLantern state={{ glow: 0.9 }} size={useEmail ? 120 : 180} rays={!useEmail} />
          </Breathe>
          <Text style={s.brand}>MUSLIMPROMAX</Text>
        </Appear>
      </View>

      <View style={s.bottom}>
        {!useEmail && (
          <>
            <Appear i={1}>
              <Text style={s.tagline}>
                Pray on time.{"\n"}Scroll less.{"\n"}
                <Text style={{ color: theme.colors.gold }}>Keep your light.</Text>
              </Text>
            </Appear>
            <Appear i={2}>
              <Text style={s.sub}>Apps pause when it's time for salah. Your circle keeps you going.</Text>
            </Appear>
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
              <Appear i={3}>
                {apple ? (
                  <GlassButton
                    label="Continue with email"
                    onPress={() => {
                      setError(null);
                      setUseEmail(true);
                    }}
                  />
                ) : (
                  <GradientButton
                    label="Continue with email"
                    onPress={() => {
                      setError(null);
                      setUseEmail(true);
                    }}
                  />
                )}
              </Appear>
              {error && <Text style={s.error} accessibilityLiveRegion="polite">{error}</Text>}
            </>
          ) : !sent ? (
            <>
              <Appear i={0}><Text style={s.formTitle}>Sign in with email</Text></Appear>
              <Text style={s.formSub}>We'll email you a 6-digit code. No password, ever.</Text>
              <TextInput
                style={s.input}
                placeholder="you@email.com"
                placeholderTextColor="rgba(245,247,255,0.4)"
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                textContentType="emailAddress"
                value={email}
                onChangeText={setEmail}
                accessibilityLabel="Email address"
              />
              <GradientButton
                label={busy ? "Sending…" : cooldown > 0 ? `Send code (${cooldown}s)` : "Send code"}
                onPress={send}
                disabled={busy || !email || cooldown > 0}
              />
              {error && <Text style={s.error} accessibilityLiveRegion="polite">{error}</Text>}
              <Pressable style={s.link} onPress={() => setUseEmail(false)} accessibilityRole="button">
                <Text style={s.linkText}>Back</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Appear i={0}><Text style={s.formTitle}>Check your email</Text></Appear>
              <Text style={s.formSub}>Enter the 6-digit code we sent to {email.trim()}.</Text>
              <CodeBoxes code={code} onChange={setCode} onDone={() => code.length >= 6 && verify()} />
              <GradientButton label={busy ? "Checking…" : "Verify"} onPress={verify} disabled={busy || code.length < 6} />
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

/** Six glass boxes over one hidden input, so iOS code autofill still works. */
function CodeBoxes({ code, onChange, onDone }: { code: string; onChange: (c: string) => void; onDone: () => void }) {
  const ref = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(true);
  const n = Math.max(6, code.length);
  return (
    <Pressable onPress={() => ref.current?.focus()} accessibilityLabel="Sign-in code" style={s.boxes}>
      {Array.from({ length: n }, (_, i) => {
        const active = focused && (i === code.length || (i === n - 1 && code.length === n));
        return (
          <View key={i} style={[s.box, n > 6 && { width: 36 }, !!code[i] && s.boxFilled, active && s.boxActive]}>
            <Text style={s.boxText}>{code[i] ?? ""}</Text>
          </View>
        );
      })}
      <TextInput
        ref={ref}
        value={code}
        onChangeText={(t) => {
          const v = t.replace(/\D/g, "").slice(0, 10);
          if (v.length > code.length) haptic("selection");
          onChange(v);
        }}
        onSubmitEditing={onDone}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        autoFocus
        maxLength={10}
        caretHidden
        style={s.hiddenInput}
        accessibilityLabel="Sign-in code"
      />
    </Pressable>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  top: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 54, gap: 4 },
  brand: { fontSize: 12, fontWeight: "800", letterSpacing: 4, color: "rgba(245,247,255,0.7)", marginTop: 6 },
  bottom: { paddingHorizontal: 28, paddingBottom: 40, gap: 14 },
  tagline: { fontFamily: fonts.display, fontSize: 42, lineHeight: 47, color: theme.colors.text },
  sub: { fontSize: 16, lineHeight: 23, color: "rgba(245,247,255,0.8)" },
  actions: { gap: 10, marginTop: 10 },
  apple: { width: "100%", height: 54 },
  whiteBtn: { backgroundColor: "#FFFFFF", borderRadius: 999, padding: 17, alignItems: "center" },
  whiteText: { color: "#000", fontWeight: "600", fontSize: 17 },
  glassBtn: {
    backgroundColor: "rgba(245,247,255,0.12)",
    borderWidth: 1,
    borderColor: "rgba(245,247,255,0.2)",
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
  formSub: { fontSize: 15, color: "rgba(245,247,255,0.75)", marginBottom: 4 },
  input: {
    backgroundColor: "rgba(16,23,58,0.85)",
    color: theme.colors.text,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.surface2,
    padding: 16,
    fontSize: 17,
  },
  codeInput: { fontSize: 26, letterSpacing: 10, textAlign: "center", fontVariant: ["tabular-nums"] },
  link: { padding: 8, alignItems: "center" },
  linkText: { color: "rgba(245,247,255,0.8)", fontWeight: "600" },
  boxes: { flexDirection: "row", justifyContent: "center", gap: 8, marginVertical: 6 },
  box: {
    width: 46,
    height: 58,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
  },
  boxFilled: { backgroundColor: "rgba(61,220,151,0.1)", borderColor: "rgba(61,220,151,0.45)" },
  boxActive: { borderColor: theme.colors.gold, borderWidth: 1.5, shadowColor: theme.colors.gold, shadowOpacity: 0.6, shadowRadius: 10 },
  boxText: { fontSize: 24, fontWeight: "700", color: theme.colors.text, fontVariant: ["tabular-nums"] },
  hiddenInput: { position: "absolute", width: 1, height: 1, opacity: 0.01 },
  error: { color: "#F4A08C", fontSize: 14, lineHeight: 19, textAlign: "center" },
  legal: { fontSize: 12, textAlign: "center", color: "rgba(245,247,255,0.6)" },
});
