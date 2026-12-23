import { Platform } from "react-native";
import * as Location from "expo-location";
import { Fix } from "../../lib/whereAmI";
import { countryFromTimeZone } from "./timeZoneCountry";

export type Place = { city: string | null; region: string | null; country: string | null; countryName: string | null };

/**
 * City and country for a location. Browsers can't look places up, so there the
 * clock's time zone tells us the country, which picks the calculation method.
 */
export async function placeAt({ lat, lng }: Fix): Promise<Place | null> {
  if (Platform.OS === "web") {
    const country = countryFromTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
    return country ? { city: null, region: null, country, countryName: null } : null;
  }
  const [g] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng }).catch(() => []);
  return g ? { city: g.city ?? g.subregion ?? g.region, region: g.region, country: g.isoCountryCode, countryName: g.country } : null;
}
