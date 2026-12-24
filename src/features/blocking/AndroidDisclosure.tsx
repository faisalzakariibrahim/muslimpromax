/**
 * The prominent disclosure Google Play requires before an app sends anyone to
 * Accessibility settings. Full screen, plain words, and nothing happens until
 * the user taps "Agree and continue".
 */
import { Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import { theme } from "@/lib/theme";
import { fonts } from "@/lib/ui";
import { ScreenSky } from "@/lib/KaabaSky";
import { GlassButton, GlassCard, GradientButton } from "@/lib/glass";
import { useReduceMotion } from "@/lib/motion";
import { DISCLOSURE } from "./disclosure";

export function AndroidDisclosure({
  visible,
  onAgree,
  onDecline,
}: {
  visible: boolean;
  onAgree: () => void;
  onDecline: () => void;
}) {
  const reduce = useReduceMotion();
  return (
    <Modal
      visible={visible}
      animationType={reduce ? "none" : "slide"}
      onRequestClose={onDecline}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={s.wrap}>
        <ScreenSky />
        <ScrollView contentContainerStyle={s.content}>
          <Text style={s.h1} accessibilityRole="header">
            {DISCLOSURE.title}
          </Text>
          <Text style={s.p}>{DISCLOSURE.intro}</Text>

          <GlassCard style={s.card}>
            {DISCLOSURE.points.map((pt) => (
              <View key={pt.heading} style={s.point} accessible accessibilityLabel={`${pt.heading}. ${pt.body}`}>
                <Text style={s.heading}>{pt.heading}</Text>
                <Text style={s.p}>{pt.body}</Text>
              </View>
            ))}
          </GlassCard>

          <Text style={[s.p, s.next]}>{DISCLOSURE.next}</Text>

          <GradientButton
            label={DISCLOSURE.agree}
            onPress={onAgree}
            accessibilityLabel="Agree and open Accessibility settings"
            style={s.btn}
          />
          <GlassButton label={DISCLOSURE.decline} onPress={onDecline} style={s.btn} />
        </ScrollView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: theme.colors.bg },
  content: { ...theme.column, paddingHorizontal: 22, paddingTop: 72, paddingBottom: 48, gap: 14 },
  h1: { fontFamily: fonts.display, fontSize: 30, color: theme.colors.text },
  p: { color: theme.colors.textDim, fontSize: 15, lineHeight: 22 },
  card: { gap: 16, padding: 18 },
  point: { gap: 4 },
  heading: { color: theme.colors.text, fontSize: 16, fontWeight: "700" },
  next: { color: theme.colors.text },
  btn: { minHeight: 48 },
});
