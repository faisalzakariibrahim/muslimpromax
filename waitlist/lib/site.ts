/** The site's public address. Set NEXT_PUBLIC_SITE_URL in Vercel; defaults to the real domain. */
export const DEFAULT_SITE_URL = "https://muslimpromax.app";

const clean = (u: string | undefined) => {
  const v = (u ?? "").trim().replace(/\/+$/, "");
  return /^https?:\/\/[^\s/]+$/i.test(v) ? v : null;
};

/** NEXT_PUBLIC_SITE_URL if it's a valid origin, otherwise null. */
export const configuredSiteUrl = () => clean(process.env.NEXT_PUBLIC_SITE_URL);

/** For links that must always be absolute (emails, metadata). */
export const siteUrl = () => configuredSiteUrl() ?? DEFAULT_SITE_URL;

/** Where people write to be removed or to ask about their data. */
export const contactEmail = () => {
  const v = (process.env.CONTACT_EMAIL ?? "").trim();
  return /^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/.test(v) ? v : "hello@muslimpromax.app";
};
