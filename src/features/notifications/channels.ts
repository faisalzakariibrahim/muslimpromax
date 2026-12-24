/**
 * Android notification channels for prayer alerts.
 *
 * Android plays a channel's sound, not the notification's, and never lets a
 * channel's sound change. So each sound gets its own channel:
 *  - "prayer": the phone's usual alert (chime, heads-up reminders)
 *  - "adhan_<reciter>": a bundled adhan (res/raw, from app.config.ts)
 *  - "voice_<tag>_<prayer>...": the person's own greeting, made on this phone
 *    (modules/alert-sounds keeps only channels starting with "voice_")
 */
export const DEFAULT_CHANNEL = "prayer";

/** Channel id for a spoken greeting file, e.g. mpm-voice-abc-fajr-qatami.wav → voice_abc_fajr_qatami. */
export const voiceChannelId = (file: string) => "voice_" + file.replace(/^mpm-voice-|\.wav$/g, "").replace(/-/g, "_");

/** Channel id for a bundled adhan sound file. */
export const adhanChannelId = (file: string) => file.replace(/\.wav$/, "");

/** The channel that plays this notification sound. */
export function androidChannel(sound: string): string {
  if (sound.startsWith("mpm-voice-")) return voiceChannelId(sound);
  if (sound.startsWith("adhan_")) return adhanChannelId(sound);
  return DEFAULT_CHANNEL;
}
