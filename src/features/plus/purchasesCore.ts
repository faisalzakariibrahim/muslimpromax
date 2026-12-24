/**
 * Subscription state, independent of React Native so it is unit tested with a
 * mocked SDK. purchases.ts binds it to react-native-purchases (RevenueCat).
 *
 * The SDK shapes below are the parts of react-native-purchases we use; the
 * real module satisfies them structurally.
 */
import { isoPeriodToDays, unitPeriodToDays, PlanPeriod, PlusOffering, PlusPackage } from "./pricing";

export const ENTITLEMENT_ID = "plus";

// ---- SDK shapes (subset of react-native-purchases) ------------------------

export type SdkCustomerInfo = {
  entitlements: { active: Record<string, { expirationDateMillis?: number | null; periodType?: string } | undefined> };
};

export type SdkProduct = {
  identifier: string;
  price: number;
  priceString: string;
  currencyCode: string;
  pricePerMonthString?: string | null;
  introPrice?: { price: number; periodUnit: string; periodNumberOfUnits: number } | null;
  defaultOption?: { freePhase?: { billingPeriod?: { iso8601?: string } | null } | null } | null;
};

export type SdkPackage = { identifier: string; packageType: string; product: SdkProduct };

export type SdkOffering = {
  identifier: string;
  availablePackages: SdkPackage[];
  monthly: SdkPackage | null;
  annual: SdkPackage | null;
};

export type PurchasesSdk = {
  configure(config: { apiKey: string; appUserID?: string | null }): void;
  logIn(appUserID: string): Promise<{ customerInfo: SdkCustomerInfo }>;
  logOut(): Promise<SdkCustomerInfo>;
  getCustomerInfo(): Promise<SdkCustomerInfo>;
  getOfferings(): Promise<{ current: SdkOffering | null }>;
  purchasePackage(pkg: SdkPackage): Promise<{ customerInfo: SdkCustomerInfo }>;
  restorePurchases(): Promise<SdkCustomerInfo>;
  addCustomerInfoUpdateListener(listener: (info: SdkCustomerInfo) => void): void;
  removeCustomerInfoUpdateListener(listener: (info: SdkCustomerInfo) => void): boolean;
};

/** RevenueCat error codes we treat specially (PURCHASES_ERROR_CODE). */
export const RC_ERROR = {
  cancelled: "1",
  alreadyPurchased: "6",
  pending: "20",
} as const;

// ---- Our state -------------------------------------------------------------

export type PlusStatus =
  /** Not started yet. */
  | "idle"
  /** Checking the subscription / loading prices. */
  | "loading"
  | "ready"
  /** This build can't sell: Expo Go, web, or no SDK key. */
  | "unavailable"
  | "error";

export type PlusSnapshot = {
  status: PlusStatus;
  isPlus: boolean;
  offering: PlusOffering | null;
  /** Why purchases aren't possible, when status is "unavailable". */
  unavailableReason: string | null;
  error: string | null;
};

export type PurchaseResult =
  | { kind: "success"; isPlus: boolean }
  | { kind: "cancelled" }
  | { kind: "pending" }
  | { kind: "already" }
  | { kind: "unavailable"; message: string }
  | { kind: "error"; message: string };

export type RestoreResult =
  | { kind: "restored" }
  | { kind: "nothing" }
  | { kind: "unavailable"; message: string }
  | { kind: "error"; message: string };

// ---- Pure helpers ----------------------------------------------------------

export function hasPlus(info: SdkCustomerInfo | null | undefined): boolean {
  return !!info?.entitlements?.active?.[ENTITLEMENT_ID];
}

function trialDaysOf(p: SdkProduct): number | null {
  // Google Play: the base plan's default offer carries a free phase.
  const play = isoPeriodToDays(p.defaultOption?.freePhase?.billingPeriod?.iso8601);
  if (play) return play;
  // App Store: an introductory offer priced at 0.
  if (p.introPrice && p.introPrice.price === 0) return unitPeriodToDays(p.introPrice.periodUnit, p.introPrice.periodNumberOfUnits);
  return null;
}

export function toPlusPackage(pkg: SdkPackage, period: PlanPeriod): PlusPackage {
  const p = pkg.product;
  return {
    id: pkg.identifier,
    period,
    productId: p.identifier,
    price: p.price,
    priceString: p.priceString,
    currencyCode: p.currencyCode,
    pricePerMonthString: p.pricePerMonthString ?? null,
    trialDays: trialDaysOf(p),
  };
}

/** Pick the monthly and yearly packages from an offering. */
export function toPlusOffering(o: SdkOffering | null | undefined): PlusOffering | null {
  if (!o) return null;
  const find = (type: string) => o.availablePackages.find((x) => x.packageType === type) ?? null;
  const monthly = o.monthly ?? find("MONTHLY");
  const yearly = o.annual ?? find("ANNUAL");
  if (!monthly && !yearly) return null;
  return {
    monthly: monthly ? toPlusPackage(monthly, "monthly") : null,
    yearly: yearly ? toPlusPackage(yearly, "yearly") : null,
  };
}

function errCode(e: unknown): string | undefined {
  const c = (e as { code?: unknown })?.code;
  return c == null ? undefined : String(c);
}

function errMessage(e: unknown): string {
  const m = (e as { message?: unknown })?.message;
  return typeof m === "string" && m ? m : "Something went wrong. Try again in a moment.";
}

/** Map an SDK purchase failure to what the paywall does. */
export function classifyPurchaseError(e: unknown): PurchaseResult {
  const code = errCode(e);
  if (code === RC_ERROR.cancelled || (e as { userCancelled?: unknown })?.userCancelled === true) return { kind: "cancelled" };
  if (code === RC_ERROR.pending) return { kind: "pending" };
  if (code === RC_ERROR.alreadyPurchased) return { kind: "already" };
  return { kind: "error", message: errMessage(e) };
}

// ---- Controller ------------------------------------------------------------

export type ControllerOptions = {
  /** Lazily load the SDK; return null when this build has no native module. */
  loadSdk: () => PurchasesSdk | null;
  /** Public SDK key for this platform; empty means "not set up". */
  apiKey: string | null | undefined;
  /** Why the SDK can't be used here (Expo Go, web), or null when it can. */
  unavailableReason: string | null;
  /** Server-side fallback when the SDK can't run (web): reads `entitlements`. */
  fetchServerPlus?: (userId: string) => Promise<boolean>;
};

const INITIAL: PlusSnapshot = { status: "idle", isPlus: false, offering: null, unavailableReason: null, error: null };

export function createPurchasesController(opts: ControllerOptions) {
  let snap: PlusSnapshot = INITIAL;
  const subs = new Set<() => void>();
  let sdk: PurchasesSdk | null = null;
  let configured = false;
  /** The RevenueCat app user id we're logged in as (Supabase user id), or null when anonymous. */
  let loggedInAs: string | null = null;
  /** Every SDK identity change runs in order. */
  let queue: Promise<unknown> = Promise.resolve();

  const set = (patch: Partial<PlusSnapshot>) => {
    snap = { ...snap, ...patch };
    subs.forEach((f) => f());
  };

  const onInfo = (info: SdkCustomerInfo) => set({ isPlus: hasPlus(info) });

  const serial = <T,>(fn: () => Promise<T>): Promise<T> => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => undefined);
    return run;
  };

  function unavailableMessage(): string | null {
    if (opts.unavailableReason) return opts.unavailableReason;
    if (!opts.apiKey) return "Subscriptions aren't set up in this build yet.";
    return null;
  }

  async function loadOffering() {
    if (!sdk) return;
    try {
      const o = await sdk.getOfferings();
      set({ offering: toPlusOffering(o.current) });
    } catch (e) {
      set({ error: errMessage(e) });
    }
  }

  /**
   * Configure once and follow the signed-in user. Safe to call on every auth
   * change; repeated calls with the same user do nothing.
   */
  function identify(userId: string | null): Promise<void> {
    return serial(async () => {
      const reason = unavailableMessage();
      if (reason) {
        if (opts.fetchServerPlus && userId) {
          set({ status: "loading", unavailableReason: reason });
          const plus = await opts.fetchServerPlus(userId).catch(() => false);
          set({ status: "unavailable", isPlus: plus });
        } else {
          set({ status: "unavailable", unavailableReason: reason, isPlus: false });
        }
        return;
      }

      if (!configured) {
        sdk = opts.loadSdk();
        if (!sdk) {
          set({ status: "unavailable", unavailableReason: "Purchases need the installed app.", isPlus: false });
          return;
        }
        set({ status: "loading", error: null });
        try {
          sdk.configure({ apiKey: opts.apiKey as string, appUserID: userId ?? undefined });
          sdk.addCustomerInfoUpdateListener(onInfo);
          configured = true;
          loggedInAs = userId;
          const [info] = await Promise.all([sdk.getCustomerInfo(), loadOffering()]);
          set({ status: "ready", isPlus: hasPlus(info) });
        } catch (e) {
          set({ status: "error", error: errMessage(e) });
        }
        return;
      }

      if (!sdk || userId === loggedInAs) return;
      set({ status: "loading", error: null });
      try {
        if (userId) {
          const { customerInfo } = await sdk.logIn(userId);
          loggedInAs = userId;
          set({ status: "ready", isPlus: hasPlus(customerInfo) });
        } else {
          // RevenueCat rejects logOut for an anonymous user, so only after a logIn.
          const info = await sdk.logOut();
          loggedInAs = null;
          set({ status: "ready", isPlus: hasPlus(info) });
        }
      } catch (e) {
        set({ status: "error", error: errMessage(e) });
      }
    });
  }

  async function purchase(pkgId: string): Promise<PurchaseResult> {
    const reason = unavailableMessage();
    if (reason || !sdk || !configured) return { kind: "unavailable", message: reason ?? "Purchases need the installed app." };
    if (snap.isPlus) return { kind: "already" };
    let raw: SdkPackage | undefined;
    try {
      const o = await sdk.getOfferings();
      raw = o.current?.availablePackages.find((p) => p.identifier === pkgId);
    } catch (e) {
      return { kind: "error", message: errMessage(e) };
    }
    if (!raw) return { kind: "error", message: "That plan isn't available right now. Try again in a moment." };
    try {
      const { customerInfo } = await sdk.purchasePackage(raw);
      const isPlus = hasPlus(customerInfo);
      set({ isPlus });
      return { kind: "success", isPlus };
    } catch (e) {
      const r = classifyPurchaseError(e);
      if (r.kind === "already") {
        // The store says they already own it: pull it onto this account.
        const restored = await restore();
        return restored.kind === "restored" ? { kind: "success", isPlus: true } : r;
      }
      return r;
    }
  }

  async function restore(): Promise<RestoreResult> {
    const reason = unavailableMessage();
    if (reason || !sdk || !configured) return { kind: "unavailable", message: reason ?? "Purchases need the installed app." };
    try {
      const info = await sdk.restorePurchases();
      const isPlus = hasPlus(info);
      set({ isPlus });
      return isPlus ? { kind: "restored" } : { kind: "nothing" };
    } catch (e) {
      return { kind: "error", message: errMessage(e) };
    }
  }

  return {
    getSnapshot: () => snap,
    subscribe(fn: () => void) {
      subs.add(fn);
      return () => {
        subs.delete(fn);
      };
    },
    identify,
    purchase,
    restore,
    refreshOffering: () => serial(loadOffering),
    /** Test helper: stop listening. */
    dispose() {
      if (sdk && configured) sdk.removeCustomerInfoUpdateListener(onInfo);
      subs.clear();
    },
  };
}

export type PurchasesController = ReturnType<typeof createPurchasesController>;
