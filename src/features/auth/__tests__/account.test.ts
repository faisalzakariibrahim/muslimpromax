const log: string[] = [];
let rpcError: any = null;
let signOutErrors: any[] = [];
jest.mock("../../../lib/supabase", () => ({
  supabase: {
    rpc: async (fn: string) => (log.push(`rpc:${fn}`), { error: rpcError }),
    auth: {
      signOut: async (o?: { scope: string }) => (log.push(`signOut:${o?.scope ?? "all"}`), { error: signOutErrors.shift() ?? null }),
    },
  },
}));
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getAllKeys: async () => ["mpm.tasbihTotals", "mpm.voiceClips", "someone-elses-key"],
    multiRemove: async (k: string[]) => void log.push(`wipe:${k.join()}`),
  },
}));
jest.mock("../../notifications/prayerNotifications", () => ({ cancelPrayerNotifications: async () => void log.push("cancelAlerts") }));
jest.mock("../../notifications/voice", () => ({ deleteVoiceClips: async () => void log.push("deleteClips") }));

import { deleteAccount, signOut } from "../account";

beforeEach(() => {
  log.length = 0;
  rpcError = null;
  signOutErrors = [];
});

describe("deleteAccount", () => {
  it("deletes on the server first, then clears this phone and signs out", async () => {
    await deleteAccount();
    expect(log).toEqual(["rpc:delete_my_account", "cancelAlerts", "deleteClips", "wipe:mpm.tasbihTotals,mpm.voiceClips", "signOut:local"]);
  });
  it("keeps everything on the phone when the server did not delete", async () => {
    rpcError = { message: "offline" };
    await expect(deleteAccount()).rejects.toThrow(/nothing was deleted/i);
    expect(log).toEqual(["rpc:delete_my_account"]);
  });
});

describe("signOut", () => {
  it("stops this person's alerts and removes their spoken name, so the next person never hears it", async () => {
    await signOut();
    expect(log).toEqual(["cancelAlerts", "deleteClips", "signOut:all"]);
  });
  it("still signs this device out when the server can't be reached", async () => {
    signOutErrors = [{ message: "offline" }];
    await signOut();
    expect(log).toContain("signOut:local");
  });
});
