import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    // Personal status pages (/w/CODE) and the API stay out of search engines.
    rules: { userAgent: "*", allow: "/", disallow: ["/w/", "/api/"] },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
