/**
 * The screen-time config plugin's Android manifest edit, and the disclosure
 * copy Google Play reviews. Both are policy-sensitive, so they're pinned here.
 */
jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: async () => null, setItem: async () => {} }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { addSalahFocusToManifest } = require("../../../../plugins/withScreenTime.js");
import { DISCLOSURE } from "../disclosure";

type Node = { $?: Record<string, string>; [k: string]: unknown };

function manifest() {
  return {
    manifest: {
      $: { "xmlns:android": "http://schemas.android.com/apk/res/android" },
      "uses-permission": [],
      application: [{ $: { "android:name": ".MainApplication" }, activity: [{ $: { "android:name": ".MainActivity" } }] }],
    },
  };
}

describe("Salah Focus manifest entries", () => {
  const m = addSalahFocusToManifest(addSalahFocusToManifest(manifest(), "com.flicktek.muslimpromax"), "com.flicktek.muslimpromax");
  const app = m.manifest.application[0];

  it("registers the accessibility service once, bound only by the system", () => {
    const services = (app.service as Node[]).filter((s) => s.$?.["android:name"] === "expo.modules.screentime.SalahFocusService");
    expect(services).toHaveLength(1);
    expect(services[0].$!["android:permission"]).toBe("android.permission.BIND_ACCESSIBILITY_SERVICE");
    expect(JSON.stringify(services[0])).toContain("@xml/salah_focus_accessibility");
  });

  it("adds the block screen, not exported, out of recents", () => {
    const acts = (app.activity as Node[]).filter((a) => a.$?.["android:name"] === "expo.modules.screentime.BlockActivity");
    expect(acts).toHaveLength(1);
    expect(acts[0].$!["android:exported"]).toBe("false");
    expect(acts[0].$!["android:excludeFromRecents"]).toBe("true");
    expect(acts[0].$!["android:taskAffinity"]).toBe("com.flicktek.muslimpromax.salahfocus");
  });

  it("asks to see launcher apps via <queries>, never QUERY_ALL_PACKAGES", () => {
    const intents = (m.manifest as unknown as { queries: { intent: Node[] }[] }).queries[0].intent;
    expect(intents).toHaveLength(4);
    expect(JSON.stringify(intents)).toContain("android.intent.category.LAUNCHER");
    expect(JSON.stringify(m)).not.toContain("QUERY_ALL_PACKAGES");
  });
});

describe("Accessibility disclosure copy", () => {
  const text = [DISCLOSURE.intro, ...DISCLOSURE.points.map((p) => `${p.heading} ${p.body}`), DISCLOSURE.next].join(" ");

  it("says what is accessed, why, and that nothing leaves the phone", () => {
    expect(text).toMatch(/Accessibility Service/);
    expect(text).toMatch(/which app is open/);
    expect(text).toMatch(/prayer/);
    expect(text).toMatch(/Nothing is collected, stored or sent off your phone/);
  });

  it("has an explicit agree action and a way out", () => {
    expect(DISCLOSURE.agree).toMatch(/Agree/);
    expect(DISCLOSURE.decline).toBeTruthy();
  });
});
