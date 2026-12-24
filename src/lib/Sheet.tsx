import { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { theme } from "@/lib/theme";
import { useTone } from "@/lib/tone";
import { AccentText, fonts } from "@/lib/ui";

/** Bottom sheet with a title. Tapping outside, or Close, dismisses it. */
export function Sheet({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const tone = useTone();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={s.scrim} onPress={onClose} accessible={false} />
        <View style={[s.sheet, { backgroundColor: tone.solid, borderColor: tone.edge }]}>
          <View style={s.grabber} />
          <View style={s.head}>
            <Text style={s.title}>{title}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" hitSlop={12}>
              <AccentText style={s.close}>Close</AccentText>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, justifyContent: "flex-end" },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.55)" },
  sheet: {
    maxHeight: "88%",
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    borderWidth: 1,
    borderBottomWidth: 0,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  grabber: { width: 40, height: 5, borderRadius: 3, backgroundColor: theme.colors.surface2, alignSelf: "center" },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 8, marginBottom: 12 },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 24, color: theme.colors.text },
  close: { fontSize: 15, fontWeight: "600" },
  body: { gap: 12, paddingBottom: 34 },
});
