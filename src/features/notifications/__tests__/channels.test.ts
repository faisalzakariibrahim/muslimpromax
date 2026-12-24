import { androidChannel, voiceChannelId } from "../channels";
import { ALERT_FILE } from "../soundFiles";

it("gives each bundled adhan its own channel, named like the sound", () => {
  for (const file of Object.values(ALERT_FILE)) expect(androidChannel(file)).toBe(file.replace(/\.wav$/, ""));
});

it("puts spoken greetings on voice_ channels the native module manages", () => {
  expect(androidChannel("mpm-voice-1a2b-fajr.wav")).toBe("voice_1a2b_fajr");
  expect(androidChannel("mpm-voice-1a2b-fajr-alafasy_fajr.wav")).toBe("voice_1a2b_fajr_alafasy_fajr");
  // A new name or voice changes the file, so it gets a fresh channel (Android can't change a channel's sound).
  expect(voiceChannelId("mpm-voice-zz-fajr.wav")).not.toBe(voiceChannelId("mpm-voice-1a2b-fajr.wav"));
});

it("uses only characters Android allows in channel ids", () => {
  for (const s of ["mpm-voice-1a2b-isha-qatami.wav", ...Object.values(ALERT_FILE), "default"])
    expect(androidChannel(s)).toMatch(/^[a-z0-9_]+$/);
});

it("sends the usual chime and anything unknown to the plain prayer channel", () => {
  expect(androidChannel("default")).toBe("prayer");
  expect(androidChannel("something.wav")).toBe("prayer");
});
