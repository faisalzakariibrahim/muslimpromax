import { countryFromTimeZone } from "../timeZoneCountry";
import { recommendedMadhab, recommendedMethod } from "../../../lib/prayerTimes";

it.each([
  ["America/New_York", "US", "NorthAmerica"],
  ["America/Toronto", "CA", "NorthAmerica"],
  ["Asia/Riyadh", "SA", "UmmAlQura"],
  ["Asia/Karachi", "PK", "Karachi"],
  ["Asia/Calcutta", "IN", "Karachi"],
  ["Europe/London", "GB", "MoonsightingCommittee"],
  ["Europe/Istanbul", "TR", "Turkey"],
])("%s is in %s and uses %s", (zone, country, method) => {
  expect(countryFromTimeZone(zone)).toBe(country);
  expect(recommendedMethod(countryFromTimeZone(zone))).toBe(method);
});

it("leaves the worldwide default for places without their own rule", () => {
  expect(countryFromTimeZone("Africa/Accra")).toBeNull();
  expect(countryFromTimeZone("Europe/Paris")).toBeNull();
  expect(countryFromTimeZone(undefined)).toBeNull();
  expect(recommendedMadhab(countryFromTimeZone("Asia/Dhaka"))).toBe("hanafi");
});
