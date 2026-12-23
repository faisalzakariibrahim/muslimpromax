import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { theme } from "@/lib/theme";
import { GlassButton, GlassCard, GradientButton } from "@/lib/glass";
import { ConfirmSheet } from "@/lib/ConfirmSheet";
import { OpenPage, leavePage } from "@/features/legal/LegalPage";
import { useSession } from "@/features/auth/useSession";
import { deleteAccount } from "@/features/auth/account";

const GOES = [
  "Your account, name and email",
  "Your prayer log, streak and Period Pause dates",
  "Your posts and reactions in every circle",
  "Your settings, tasbih counts and spoken alerts on this device",
];

/** Public: Google Play needs a web link that explains how to delete an account. */
export default function DeleteAccount() {
  const { session, loading } = useSession();
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <OpenPage title="Account deleted">
        <GlassCard style={s.card} radius={24}>
          <Text style={s.text}>Your account and everything saved with it are gone. You're welcome back any time. May Allah accept your prayers.</Text>
        </GlassCard>
        <GradientButton label="Done" onPress={() => router.replace("/auth")} />
      </OpenPage>
    );
  }

  return (
    <OpenPage title="Delete my account">
      <GlassCard style={s.card} radius={24}>
        <Text style={s.text}>This deletes, for good:</Text>
        <View style={{ gap: 8 }}>
          {GOES.map((g) => (
            <View key={g} style={s.item}>
              <View style={s.dot} />
              <Text style={[s.text, { flex: 1 }]}>{g}</Text>
            </View>
          ))}
        </View>
        <Text style={s.text}>A circle you own passes to the member who has been in it longest. If you're the only one in it, it's deleted.</Text>
      </GlassCard>

      {!loading && session && (
        <>
          <Text style={s.who}>Signed in as {session.user.email ?? "you"}</Text>
          <GlassButton label="Delete my account" onPress={() => setAsking(true)} textStyle={{ color: theme.colors.danger, fontWeight: "700" }} />
          <GlassButton label="Keep my account" onPress={leavePage} />
        </>
      )}
      {!loading && !session && (
        <>
          <Text style={s.who}>To delete your account, sign in, open the You tab, and choose Delete my account.</Text>
          <GradientButton label="Sign in" onPress={() => router.replace("/auth")} />
        </>
      )}

      <ConfirmSheet
        visible={asking}
        title="Delete for good?"
        body="This can't be undone, and we can't bring your streak or prayer log back."
        action="Yes, delete my account"
        busyLabel="Deleting…"
        onClose={() => setAsking(false)}
        onConfirm={async () => {
          await deleteAccount();
          setAsking(false);
          setDone(true);
        }}
      />
    </OpenPage>
  );
}

const s = StyleSheet.create({
  card: { padding: 20, gap: 14 },
  text: { fontSize: 15, lineHeight: 22, color: "rgba(245,247,255,0.86)" },
  item: { flexDirection: "row", gap: 12 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: theme.colors.danger },
  who: { fontSize: 14, lineHeight: 20, color: theme.colors.textDim, textAlign: "center", marginTop: 6 },
});
