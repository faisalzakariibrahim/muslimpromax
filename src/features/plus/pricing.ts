/**
 * Paywall wording and price maths. Pure, so it is unit tested.
 *
 * Prices always come from the store (localized, in the buyer's currency).
 * FALLBACK_PRICES are only shown while the offering is loading or when this
 * build can't sell (Expo Go, web), and the buy button is disabled then.
 */

export type PlanPeriod = "monthly" | "yearly";

/** One subscription option, reduced from RevenueCat's package to what the paywall shows. */
export type PlusPackage = {
  /** RevenueCat package identifier ("$rc_monthly", "$rc_annual"). */
  id: string;
  period: PlanPeriod;
  /** Store product id, e.g. "plus:monthly" on Google Play. */
  productId: string;
  /** Numeric price in `currencyCode`. */
  price: number;
  /** Localized price, e.g. "$4.99" or "4,99 €". */
  priceString: string;
  currencyCode: string;
  /** Localized price per month, from the store when it gives one. */
  pricePerMonthString: string | null;
  /** Free-trial length in days, or null when this buyer gets no trial. */
  trialDays: number | null;
};

export type PlusOffering = { monthly: PlusPackage | null; yearly: PlusPackage | null };

/** The owner's list prices (USD). Display-only fallback. */
export const FALLBACK_PRICES: Record<PlanPeriod, string> = { monthly: "$4.99", yearly: "$29.99" };
export const TRIAL_DAYS = 7;

/**
 * Days in an ISO-8601 period such as "P7D", "P1W", "P1M". Months count as 30
 * days and years as 365; only used for trial copy, which is days or weeks.
 */
export function isoPeriodToDays(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const m = /^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?$/.exec(iso.trim().toUpperCase());
  if (!m) return null;
  const [y, mo, w, d] = m.slice(1).map((v) => (v ? Number(v) : 0));
  const days = y * 365 + mo * 30 + w * 7 + d;
  return days > 0 ? days : null;
}

/** Days for a period expressed as unit + count (iOS intro prices). */
export function unitPeriodToDays(unit: string | null | undefined, count: number | null | undefined): number | null {
  if (!unit || !count || count <= 0) return null;
  const per: Record<string, number> = { DAY: 1, WEEK: 7, MONTH: 30, YEAR: 365 };
  const f = per[unit.toUpperCase()];
  return f ? f * count : null;
}

/**
 * Percent saved by paying yearly instead of 12 monthly payments, rounded to a
 * whole number. Null when the two can't be compared or there's no saving.
 * $4.99/mo vs $29.99/yr → 50.
 */
export function yearlySavingsPercent(monthly: Pick<PlusPackage, "price" | "currencyCode"> | null, yearly: Pick<PlusPackage, "price" | "currencyCode"> | null): number | null {
  if (!monthly || !yearly) return null;
  if (monthly.currencyCode !== yearly.currencyCode) return null;
  if (!(monthly.price > 0) || !(yearly.price > 0)) return null;
  const pct = Math.round((1 - yearly.price / (monthly.price * 12)) * 100);
  return pct > 0 ? pct : null;
}

/** Format an amount in a currency, falling back to a plain number if Intl can't. */
export function formatMoney(amount: number, currencyCode: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: currencyCode }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currencyCode}`;
  }
}

/** "$2.50/mo" for the yearly plan. Prefers the store's own localized figure. */
export function perMonthLabel(pkg: PlusPackage): string {
  if (pkg.period === "monthly") return `${pkg.priceString}/mo`;
  const s = pkg.pricePerMonthString ?? formatMoney(Math.floor((pkg.price / 12) * 100) / 100, pkg.currencyCode);
  return `${s}/mo`;
}

const SUFFIX: Record<PlanPeriod, string> = { monthly: "/mo", yearly: "/yr" };

/** The line under a plan's name: "7 days free, then $29.99/yr". */
export function planSubtitle(pkg: PlusPackage): string {
  const price = `${pkg.priceString}${SUFFIX[pkg.period]}`;
  return pkg.trialDays ? `${pkg.trialDays} days free, then ${price}` : `${price}, cancel anytime`;
}

/** The buy button. */
export function ctaLabel(pkg: PlusPackage | null): string {
  if (!pkg) return `Start ${TRIAL_DAYS}-day free trial`;
  if (pkg.trialDays) return `Start ${pkg.trialDays}-day free trial`;
  return `Subscribe for ${pkg.priceString}${SUFFIX[pkg.period]}`;
}

export type StorePlatform = "android" | "ios" | "web" | "other";

/**
 * The auto-renew terms the stores require next to the buy button.
 * Mentions the trial, the renewal price and period, and where to cancel.
 */
export function renewalDisclosure(platform: StorePlatform, pkg: PlusPackage | null): string {
  const store = platform === "ios" ? "Apple ID" : "Google Play account";
  const where =
    platform === "ios"
      ? "Settings › your name › Subscriptions (App Store subscriptions)"
      : "the Play Store app › Payments & subscriptions › Subscriptions (Google Play subscriptions)";
  const period = pkg?.period === "monthly" ? "month" : "year";
  const price = pkg?.priceString ?? FALLBACK_PRICES[pkg?.period ?? "yearly"];
  const trial = pkg?.trialDays
    ? `After the ${pkg.trialDays}-day free trial, your ${store} is charged ${price} per ${period}. `
    : `Your ${store} is charged ${price} per ${period}. `;
  return (
    trial +
    `The subscription renews automatically unless you cancel at least 24 hours before the current period ends. ` +
    `Cancel anytime in ${where}.`
  );
}
