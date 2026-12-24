import { canUse, gateDecision, isPlusEnforced } from "../gate";

describe("enforcement switch", () => {
  it("is off unless both the feature and the env flag are on", () => {
    expect(isPlusEnforced(undefined, true)).toBe(false);
    expect(isPlusEnforced("", true)).toBe(false);
    expect(isPlusEnforced("false", true)).toBe(false);
    expect(isPlusEnforced("1", true)).toBe(false);
    expect(isPlusEnforced("true", false)).toBe(false);
    expect(isPlusEnforced("true", true)).toBe(true);
    expect(isPlusEnforced(" TRUE ", true)).toBe(true);
  });
});

describe("gating", () => {
  it("keeps everything unlocked during early access", () => {
    for (const isPlus of [true, false])
      for (const loading of [true, false]) {
        expect(gateDecision({ enforced: false, isPlus, loading })).toBe("allow");
        expect(canUse("proof", { enforced: false, isPlus, loading })).toBe(true);
        expect(canUse("brick", { enforced: false, isPlus, loading })).toBe(true);
      }
  });
  it("lets subscribers in once enforced", () => {
    expect(gateDecision({ enforced: true, isPlus: true, loading: false })).toBe("allow");
    expect(gateDecision({ enforced: true, isPlus: true, loading: true })).toBe("allow");
  });
  it("sends everyone else to the paywall once enforced", () => {
    expect(gateDecision({ enforced: true, isPlus: false, loading: false })).toBe("paywall");
    expect(canUse("proof", { enforced: true, isPlus: false, loading: false })).toBe(false);
    expect(canUse("brick", { enforced: true, isPlus: false, loading: false })).toBe(false);
  });
  it("waits while the subscription is still being checked", () => {
    expect(gateDecision({ enforced: true, isPlus: false, loading: true })).toBe("wait");
    expect(canUse("proof", { enforced: true, isPlus: false, loading: true })).toBe(false);
  });
});
