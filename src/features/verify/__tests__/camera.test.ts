import { cameraHelp, openWebCamera } from "../camera";

const web = (getUserMedia?: () => Promise<any>) => ({ mediaDevices: getUserMedia ? { getUserMedia } : undefined }) as any;
const fails = (name: string) => web(() => Promise.reject(Object.assign(new Error("x"), { name })));

describe("openWebCamera", () => {
  it("says yes and switches the test stream off again", async () => {
    const stop = jest.fn();
    expect(await openWebCamera(web(async () => ({ getTracks: () => [{ stop }] })))).toBe("ok");
    expect(stop).toHaveBeenCalled();
  });
  it.each([
    ["NotAllowedError", "blocked"],
    ["SecurityError", "blocked"],
    ["NotFoundError", "missing"],
    ["OverconstrainedError", "missing"],
    ["NotReadableError", "busy"],
    ["AbortError", "busy"],
    ["SomethingNew", "busy"],
  ])("tells %s apart as %s", async (name, want) => {
    expect(await openWebCamera(fails(name))).toBe(want);
  });
  it("knows a browser that has no camera support", async () => {
    expect(await openWebCamera(web())).toBe("unsupported");
  });
});

describe("cameraHelp", () => {
  it("tells a person whose browser blocked the camera how to switch it on", () => {
    const h = cameraHelp("blocked", "web");
    expect(h.body).toMatch(/address bar/i);
    expect(h.action).toBe("retry");
  });
  it("opens the phone's settings when the app may not ask again", () => {
    expect(cameraHelp("blocked", "ios").action).toBe("settings");
    expect(cameraHelp("blocked", "android").action).toBe("settings");
  });
  it("always has words and a next step", () => {
    for (const p of ["blocked", "missing", "busy", "unsupported"] as const)
      for (const os of ["web", "ios", "android"]) {
        const h = cameraHelp(p, os);
        expect(h.title && h.body && h.label && h.action).toBeTruthy();
      }
  });
});
