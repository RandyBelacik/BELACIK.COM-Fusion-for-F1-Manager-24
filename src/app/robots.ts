import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";

/** Application pages carry noindex themselves: a crawler has to fetch a page to see it. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/open/"] }, sitemap: `${siteUrl()}/sitemap.xml` };
}
