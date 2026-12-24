import {
  ctaLabel,
  isoPeriodToDays,
  perMonthLabel,
  planSubtitle,
  PlusPackage,
  renewalDisclosure,
  unitPeriodToDays,
  yearlySavingsPercent,
} from "../pricing";

const monthly: PlusPackage = {
  id: "$rc_monthly",
  period: "monthly",
  productId: "plus:monthly",
  price: 4.99,
  priceString: "$4.99",
  currencyCode: "USD",
  pricePerMonthString: "$4.99",
  trialDays: 7,
};
const yearly: PlusPackage = {
  id: "$rc_annual",
  period: "yearly",
  productId: "plus:yearly",
  price: 29.99,
  priceString: "$29.99",
  currencyCode: "USD",
  pricePerMonthString: "$2.49",
  trialDays: 7,
};

describe("yearly savings", () => {
  it("is 50% for $4.99/mo vs $29.99/yr", () => {
    expect(yearlySavingsPercent(monthly, yearly)).toBe(50);
  });
  it("follows local prices", () => {
    expect(yearlySavingsPercent({ price: 5.49, currencyCode: "EUR" }, { price: 32.99, currencyCode: "EUR" })).toBe(50);
    expect(yearlySavingsPercent({ price: 499, currencyCode: "INR" }, { price: 2999, currencyCode: "INR" })).toBe(50);
  });
  it("says nothing when prices can't be compared or there's no saving", () => {
    expect(yearlySavingsPercent(null, yearly)).toBeNull();
    expect(yearlySavingsPercent(monthly, null)).toBeNull();
    expect(yearlySavingsPercent(monthly, { price: 29.99, currencyCode: "EUR" })).toBeNull();
    expect(yearlySavingsPercent(monthly, { price: 70, currencyCode: "USD" })).toBeNull();
    expect(yearlySavingsPercent({ price: 0, currencyCode: "USD" }, yearly)).toBeNull();
  });
});

describe("trial periods", () => {
  it("reads ISO periods from Google Play", () => {
    expect(isoPeriodToDays("P7D")).toBe(7);
    expect(isoPeriodToDays("P1W")).toBe(7);
    expect(isoPeriodToDays("P1M")).toBe(30);
    expect(isoPeriodToDays("")).toBeNull();
    expect(isoPeriodToDays("nonsense")).toBeNull();
    expect(isoPeriodToDays("P0D")).toBeNull();
  });
  it("reads unit periods from the App Store", () => {
    expect(unitPeriodToDays("WEEK", 1)).toBe(7);
    expect(unitPeriodToDays("DAY", 7)).toBe(7);
    expect(unitPeriodToDays("FORTNIGHT", 1)).toBeNull();
    expect(unitPeriodToDays("DAY", 0)).toBeNull();
  });
});

describe("paywall copy", () => {
  it("shows the yearly price per month from the store", () => {
    expect(perMonthLabel(yearly)).toBe("$2.49/mo");
    expect(perMonthLabel(monthly)).toBe("$4.99/mo");
  });
  it("works the monthly figure out when the store doesn't give one", () => {
    expect(perMonthLabel({ ...yearly, pricePerMonthString: null })).toMatch(/2\.49/);
  });
  it("leads with the free trial", () => {
    expect(planSubtitle(yearly)).toBe("7 days free, then $29.99/yr");
    expect(planSubtitle(monthly)).toBe("7 days free, then $4.99/mo");
    expect(ctaLabel(yearly)).toBe("Start 7-day free trial");
  });
  it("drops the trial for people who already used it", () => {
    expect(planSubtitle({ ...monthly, trialDays: null })).toBe("$4.99/mo, cancel anytime");
    expect(ctaLabel({ ...monthly, trialDays: null })).toBe("Subscribe for $4.99/mo");
  });
  it("discloses auto-renewal and where to cancel, per store", () => {
    const android = renewalDisclosure("android", yearly);
    expect(android).toMatch(/7-day free trial/);
    expect(android).toMatch(/\$29\.99 per year/);
    expect(android).toMatch(/renews automatically/);
    expect(android).toMatch(/Google Play subscriptions/);
    const ios = renewalDisclosure("ios", monthly);
    expect(ios).toMatch(/\$4\.99 per month/);
    expect(ios).toMatch(/App Store subscriptions/);
    expect(renewalDisclosure("android", null)).toMatch(/\$29\.99 per year/);
  });
});
