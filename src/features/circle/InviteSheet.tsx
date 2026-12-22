import { useEffect, useState } from "react";
import { Linking, Platform, Share, StyleSheet, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { theme } from "@/lib/theme";
import { Sheet } from "@/lib/Sheet";
import { GlassButton, GradientButton } from "@/lib/glass";
import { haptic } from "@/lib/motion";
import type { Circle } from "./circle";
import { emailUrl, inviteLink, inviteMessage, smsUrl, whatsappUrl } from "./invite";

/** Some computer browsers have no share menu; the button would do nothing there. */
const CAN_SHARE = Platform.OS !== "web" || (typeof navigator !== "undefined" && "share" in navigator);

/** Without a share menu, copying is the main way to send, so it gets the main button. */
const CopyButton = CAN_SHARE ? GlassButton : GradientButton;

/** sms: and mailto: hand over to another app, so on the web they mustn't open a blank tab. */
async function openApp(url: string) {
  if (Platform.OS === "web" && !url.startsWith("http")) window.location.href = url;
  else await Linking.openURL(url);
}

/** Every way to send a circle's invite: share menu, copy, WhatsApp, text or email. */
export function InviteSheet({ circle, visible, onClose }: { circle: Circle; visible: boolean; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const message = inviteMessage(circle.name, circle.invite_code);

  useEffect(() => {
    if (!visible) {
      setCopied(false);
      setError(null);
    }
  }, [visible]);

  const copy = async () => {
    setError(null);
    const ok = await Clipboard.setStringAsync(message).catch(() => false);
    if (!ok) return setError(`Couldn't copy. The code is ${circle.invite_code}.`);
    haptic("success");
    setCopied(true);
  };

  const share = () => {
    // Closing the share menu without sending also rejects, so stay quiet.
    Share.share({ message }).catch(() => {});
  };

  const send = (app: string, url: string) => {
    setError(null);
    openApp(url).catch(() => setError(`Couldn't open ${app}. Copy the invite instead.`));
  };

  return (
    <Sheet visible={visible} title={`Invite to ${circle.name}`} onClose={onClose}>
      <View style={s.preview}>
        <Text style={s.label}>INVITE CODE</Text>
        <Text style={s.code} selectable>
          {circle.invite_code}
        </Text>
        <Text style={s.link} selectable>
          {inviteLink(circle.invite_code)}
        </Text>
      </View>

      {CAN_SHARE && <GradientButton label="Share invite" onPress={share} />}
      <CopyButton label={copied ? "Copied ✓" : "Copy invite"} onPress={copy} />
      <GlassButton label="WhatsApp" onPress={() => send("WhatsApp", whatsappUrl(message))} />
      <View style={s.row}>
        <View style={s.half}>
          <GlassButton label="Text" accessibilityLabel="Text message" onPress={() => send("your messages app", smsUrl(message))} />
        </View>
        <View style={s.half}>
          <GlassButton
            label="Email"
            onPress={() => send("your email app", emailUrl(`Join my Prayer Circle "${circle.name}"`, message))}
          />
        </View>
      </View>

      {error && (
        <Text style={s.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
      <Text style={s.note}>
        Anyone with this invite can join and see members' names, streaks and shared prayers. Send it only to people you trust.
      </Text>
    </Sheet>
  );
}

const s = StyleSheet.create({
  preview: {
    alignItems: "center",
    gap: 4,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(244,205,126,0.35)",
    backgroundColor: "rgba(244,205,126,0.08)",
  },
  label: { fontSize: 11, fontWeight: "800", letterSpacing: 1.4, color: "rgba(244,205,126,0.8)" },
  code: { fontSize: 30, fontWeight: "800", letterSpacing: 5, color: theme.colors.gold },
  link: { fontSize: 13, color: "rgba(245,247,255,0.7)", textAlign: "center" },
  row: { flexDirection: "row", gap: 12 },
  half: { flex: 1 },
  error: { fontSize: 14, color: "#FF9B8A", textAlign: "center" },
  note: { fontSize: 13, lineHeight: 18, color: "rgba(245,247,255,0.6)", textAlign: "center" },
});
