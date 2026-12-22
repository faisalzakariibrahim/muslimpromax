import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSession } from "@/features/auth/useSession";
import { Circle, joinByCode, myCircles } from "@/features/circle/circle";
import { clearPendingInvite, parseInviteCode, savePendingInvite } from "@/features/circle/invite";
import { useAppStore } from "@/lib/store";
import { EmeraldSky } from "@/lib/EmeraldSky";
import { ArtClock, ArtIcon } from "@/features/tools/ArtTile";
import { GlassButton, GradientButton } from "@/lib/glass";
import { fonts } from "@/lib/ui";
import { theme } from "@/lib/theme";

const openCircle = (c?: Circle) => router.replace({ pathname: "/(tabs)/circle", params: c ? { id: c.id } : {} });

/** Landing page for an invite link. Asks before joining, because joining shares the person's name and streak. */
export default function JoinCircle() {
  const params = useLocalSearchParams<{ code: string }>();
  const code = parseInviteCode(params.code);
  const { session, loading } = useSession();
  const onboarded = useAppStore((s) => s.onboarded);
  const [member, setMember] = useState<Circle | null>(null);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = !!session && onboarded === true;

  // Keep the invite through sign-in and setup; once the person sees this
  // page signed in, it has been delivered.
  useEffect(() => {
    if (loading || !code) return;
    if (!session || onboarded === false) savePendingInvite(code);
    else if (onboarded) clearPendingInvite();
  }, [loading, code, session, onboarded]);

  useEffect(() => {
    if (!ready || !code) return;
    myCircles()
      .then((cs) => setMember(cs.find((c) => c.invite_code === code) ?? null))
      .catch(() => {})
      .finally(() => setChecked(true));
  }, [ready, code]);

  const join = async () => {
    if (!code) return;
    setBusy(true);
    setError(null);
    try {
      openCircle(await joinByCode(code));
    } catch (e: any) {
      setError(e?.message || "Something went wrong. Try again.");
      setBusy(false);
    }
  };

  const decline = () => {
    clearPendingInvite();
    router.replace(session ? "/(tabs)" : "/auth");
  };

  if (loading || (ready && code && !checked)) {
    return (
      <View style={s.wrap}>
        <ActivityIndicator color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <View style={s.wrap}>
      <EmeraldSky />
      <View style={s.body}>
        <View style={s.icon}>
          <ArtClock>
            <ArtIcon id="circle" size={92} />
          </ArtClock>
        </View>
        {!code ? (
          <>
            <Text style={s.title}>This invite isn't valid</Text>
            <Text style={s.text}>The link may have been cut off. Ask the person who sent it to share it again.</Text>
            <GradientButton label="Continue to the app" style={s.btn} onPress={decline} />
          </>
        ) : member ? (
          <>
            <Text style={s.title}>You're already in {member.name}</Text>
            <GradientButton label="Open circle" onPress={() => openCircle(member)} />
          </>
        ) : (
          <>
            <Text style={s.title}>{ready ? "Join this Prayer Circle?" : "You're invited to a Prayer Circle"}</Text>
            <Text style={s.code}>{code}</Text>
            <Text style={s.text}>
              {ready
                ? "Members will see your name, Noor score, streak and the prayers you share."
                : "Pray on time together and keep each other going. Sign in or create a free account to join."}
            </Text>
            {ready ? (
              <GradientButton label={busy ? "Joining…" : "Join circle"} onPress={join} disabled={busy} />
            ) : (
              <GradientButton label="Continue" onPress={() => router.replace("/auth")} />
            )}
            <GlassButton label="Not now" onPress={decline} disabled={busy} />
            {error && (
              <Text style={s.error} accessibilityLiveRegion="polite">
                {error}
              </Text>
            )}
          </>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg, alignItems: "center", justifyContent: "center" },
  body: { width: "100%", maxWidth: 440, padding: 28, gap: 14, alignItems: "stretch" },
  icon: { alignItems: "center" },
  title: { fontFamily: fonts.display, fontSize: 30, lineHeight: 36, color: theme.colors.text, textAlign: "center" },
  code: { fontSize: 24, fontWeight: "800", letterSpacing: 5, color: theme.colors.gold, textAlign: "center" },
  text: { fontSize: 15, lineHeight: 22, color: "rgba(245,247,255,0.75)", textAlign: "center", marginBottom: 6 },
  btn: { marginTop: 4 },
  error: { fontSize: 14, lineHeight: 19, color: "#FF9B8A", textAlign: "center" },
});
