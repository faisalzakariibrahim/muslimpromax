import {
  classifyPurchaseError,
  createPurchasesController,
  PurchasesSdk,
  SdkCustomerInfo,
  SdkOffering,
  toPlusOffering,
} from "../purchasesCore";

const USER = "11111111-2222-4333-8444-555555555555";
const OTHER = "99999999-2222-4333-8444-555555555555";

const free: SdkCustomerInfo = { entitlements: { active: {} } };
const plus: SdkCustomerInfo = { entitlements: { active: { plus: { expirationDateMillis: Date.now() + 1e9 } } } };

const offering: SdkOffering = {
  identifier: "default",
  monthly: {
    identifier: "$rc_monthly",
    packageType: "MONTHLY",
    product: {
      identifier: "plus:monthly",
      price: 4.99,
      priceString: "$4.99",
      currencyCode: "USD",
      pricePerMonthString: "$4.99",
      defaultOption: { freePhase: { billingPeriod: { iso8601: "P1W" } } },
    },
  },
  annual: {
    identifier: "$rc_annual",
    packageType: "ANNUAL",
    product: {
      identifier: "com.flicktek.muslimpromax.plus.yearly",
      price: 29.99,
      priceString: "$29.99",
      currencyCode: "USD",
      pricePerMonthString: "$2.49",
      introPrice: { price: 0, periodUnit: "DAY", periodNumberOfUnits: 7 },
    },
  },
  availablePackages: [],
};
offering.availablePackages = [offering.monthly!, offering.annual!];

/** A stand-in for react-native-purchases. */
function mockSdk(over: Partial<Record<keyof PurchasesSdk, jest.Mock>> = {}) {
  const listeners: ((i: SdkCustomerInfo) => void)[] = [];
  const sdk = {
    configure: jest.fn(),
    logIn: jest.fn(async () => ({ customerInfo: free })),
    logOut: jest.fn(async () => free),
    getCustomerInfo: jest.fn(async () => free),
    getOfferings: jest.fn(async () => ({ current: offering })),
    purchasePackage: jest.fn(async () => ({ customerInfo: plus })),
    restorePurchases: jest.fn(async () => free),
    addCustomerInfoUpdateListener: jest.fn((l: (i: SdkCustomerInfo) => void) => listeners.push(l)),
    removeCustomerInfoUpdateListener: jest.fn(() => true),
    ...over,
  };
  return { sdk, emit: (i: SdkCustomerInfo) => listeners.forEach((l) => l(i)) };
}

const make = (sdk: PurchasesSdk | null, extra: Partial<Parameters<typeof createPurchasesController>[0]> = {}) =>
  createPurchasesController({ loadSdk: () => sdk, apiKey: "goog_public", unavailableReason: null, ...extra });

describe("offerings", () => {
  it("maps monthly and yearly with trials from both stores", () => {
    const o = toPlusOffering(offering)!;
    expect(o.monthly).toMatchObject({ id: "$rc_monthly", period: "monthly", priceString: "$4.99", trialDays: 7 });
    expect(o.yearly).toMatchObject({ id: "$rc_annual", period: "yearly", priceString: "$29.99", trialDays: 7 });
  });
  it("finds packages by type when the shortcuts are missing", () => {
    const o = toPlusOffering({ ...offering, monthly: null, annual: null })!;
    expect(o.monthly?.id).toBe("$rc_monthly");
    expect(o.yearly?.id).toBe("$rc_annual");
  });
  it("is null with no offering", () => {
    expect(toPlusOffering(null)).toBeNull();
    expect(toPlusOffering({ ...offering, monthly: null, annual: null, availablePackages: [] })).toBeNull();
  });
});

describe("startup and sign-in", () => {
  it("configures once with the Supabase user id and loads prices", async () => {
    const { sdk } = mockSdk();
    const c = make(sdk);
    await c.identify(USER);
    await c.identify(USER);
    expect(sdk.configure).toHaveBeenCalledTimes(1);
    expect(sdk.configure).toHaveBeenCalledWith({ apiKey: "goog_public", appUserID: USER });
    expect(sdk.logIn).not.toHaveBeenCalled();
    expect(c.getSnapshot()).toMatchObject({ status: "ready", isPlus: false });
    expect(c.getSnapshot().offering?.yearly?.priceString).toBe("$29.99");
  });

  it("picks up an existing subscription", async () => {
    const { sdk } = mockSdk({ getCustomerInfo: jest.fn(async () => plus) });
    const c = make(sdk);
    await c.identify(USER);
    expect(c.getSnapshot().isPlus).toBe(true);
  });

  it("logs in on sign-in and out on sign-out, but never logs out an anonymous user", async () => {
    const { sdk } = mockSdk({ logIn: jest.fn(async () => ({ customerInfo: plus })) });
    const c = make(sdk);
    await c.identify(null);
    expect(sdk.configure).toHaveBeenCalledWith({ apiKey: "goog_public", appUserID: undefined });
    await c.identify(null);
    expect(sdk.logOut).not.toHaveBeenCalled();
    await c.identify(USER);
    expect(sdk.logIn).toHaveBeenCalledWith(USER);
    expect(c.getSnapshot().isPlus).toBe(true);
    await c.identify(null);
    expect(sdk.logOut).toHaveBeenCalledTimes(1);
    expect(c.getSnapshot().isPlus).toBe(false);
  });

  it("switches accounts in order even when calls overlap", async () => {
    const { sdk } = mockSdk();
    const c = make(sdk);
    await Promise.all([c.identify(USER), c.identify(OTHER), c.identify(OTHER)]);
    expect(sdk.configure).toHaveBeenCalledTimes(1);
    expect(sdk.logIn).toHaveBeenCalledTimes(1);
    expect(sdk.logIn).toHaveBeenCalledWith(OTHER);
  });

  it("follows customer-info updates (renewal, expiry, refund)", async () => {
    const { sdk, emit } = mockSdk();
    const c = make(sdk);
    const seen = jest.fn();
    c.subscribe(seen);
    await c.identify(USER);
    emit(plus);
    expect(c.getSnapshot().isPlus).toBe(true);
    emit(free);
    expect(c.getSnapshot().isPlus).toBe(false);
    expect(seen).toHaveBeenCalled();
  });

  it("reports an SDK failure instead of throwing", async () => {
    const { sdk } = mockSdk({ getCustomerInfo: jest.fn(async () => Promise.reject(new Error("offline"))) });
    const c = make(sdk);
    await c.identify(USER);
    expect(c.getSnapshot()).toMatchObject({ status: "error", error: "offline" });
  });
});

describe("builds that can't sell", () => {
  it("Expo Go: no native module", async () => {
    const c = make(null);
    await c.identify(USER);
    expect(c.getSnapshot()).toMatchObject({ status: "unavailable", unavailableReason: "Purchases need the installed app." });
    expect(await c.purchase("$rc_monthly")).toEqual({ kind: "unavailable", message: "Purchases need the installed app." });
    expect((await c.restore()).kind).toBe("unavailable");
  });

  it("no SDK key in this build", async () => {
    const { sdk } = mockSdk();
    const c = make(sdk, { apiKey: "" });
    await c.identify(USER);
    expect(c.getSnapshot().status).toBe("unavailable");
    expect(sdk.configure).not.toHaveBeenCalled();
  });

  it("web: reads the server's entitlement row instead", async () => {
    const fetchServerPlus = jest.fn(async () => true);
    const c = make(null, { unavailableReason: "Subscribe in the app.", fetchServerPlus });
    await c.identify(USER);
    expect(fetchServerPlus).toHaveBeenCalledWith(USER);
    expect(c.getSnapshot()).toMatchObject({ status: "unavailable", isPlus: true, unavailableReason: "Subscribe in the app." });
    await c.identify(null);
    expect(c.getSnapshot().isPlus).toBe(false);
  });
});

describe("buying", () => {
  async function ready(over: Parameters<typeof mockSdk>[0] = {}) {
    const m = mockSdk(over);
    const c = make(m.sdk);
    await c.identify(USER);
    return { c, sdk: m.sdk };
  }

  it("buys the chosen package and unlocks Plus", async () => {
    const { c, sdk } = await ready();
    expect(await c.purchase("$rc_annual")).toEqual({ kind: "success", isPlus: true });
    expect(sdk.purchasePackage).toHaveBeenCalledWith(offering.annual);
    expect(c.getSnapshot().isPlus).toBe(true);
  });

  it("is silent when the buyer cancels", async () => {
    const { c } = await ready({ purchasePackage: jest.fn(async () => Promise.reject({ code: "1", message: "cancelled", userCancelled: true })) });
    expect(await c.purchase("$rc_monthly")).toEqual({ kind: "cancelled" });
    expect(c.getSnapshot().isPlus).toBe(false);
  });

  it("reports a pending Google Play payment", async () => {
    const { c } = await ready({ purchasePackage: jest.fn(async () => Promise.reject({ code: "20", message: "pending" })) });
    expect(await c.purchase("$rc_monthly")).toEqual({ kind: "pending" });
  });

  it("restores when the store says it's already owned", async () => {
    const { c, sdk } = await ready({
      purchasePackage: jest.fn(async () => Promise.reject({ code: "6", message: "owned" })),
      restorePurchases: jest.fn(async () => plus),
    });
    expect(await c.purchase("$rc_monthly")).toEqual({ kind: "success", isPlus: true });
    expect(sdk.restorePurchases).toHaveBeenCalled();
  });

  it("doesn't sell Plus twice", async () => {
    const { c, sdk } = await ready({ getCustomerInfo: jest.fn(async () => plus) });
    expect(await c.purchase("$rc_monthly")).toEqual({ kind: "already" });
    expect(sdk.purchasePackage).not.toHaveBeenCalled();
  });

  it("shows other errors", async () => {
    const { c } = await ready({ purchasePackage: jest.fn(async () => Promise.reject({ code: "2", message: "Store problem" })) });
    expect(await c.purchase("$rc_monthly")).toEqual({ kind: "error", message: "Store problem" });
  });

  it("refuses an unknown package", async () => {
    const { c } = await ready();
    expect((await c.purchase("$rc_lifetime")).kind).toBe("error");
  });
});

describe("restoring", () => {
  it("restores an active subscription", async () => {
    const { sdk } = mockSdk({ restorePurchases: jest.fn(async () => plus) });
    const c = make(sdk);
    await c.identify(USER);
    expect(await c.restore()).toEqual({ kind: "restored" });
    expect(c.getSnapshot().isPlus).toBe(true);
  });
  it("says when there's nothing to restore", async () => {
    const { sdk } = mockSdk();
    const c = make(sdk);
    await c.identify(USER);
    expect(await c.restore()).toEqual({ kind: "nothing" });
  });
  it("reports a failure", async () => {
    const { sdk } = mockSdk({ restorePurchases: jest.fn(async () => Promise.reject(new Error("network"))) });
    const c = make(sdk);
    await c.identify(USER);
    expect(await c.restore()).toEqual({ kind: "error", message: "network" });
  });
});

describe("error classification", () => {
  it("treats the deprecated userCancelled flag as a cancel too", () => {
    expect(classifyPurchaseError({ userCancelled: true })).toEqual({ kind: "cancelled" });
    expect(classifyPurchaseError(new Error("boom"))).toEqual({ kind: "error", message: "boom" });
    expect(classifyPurchaseError(undefined).kind).toBe("error");
  });
});
