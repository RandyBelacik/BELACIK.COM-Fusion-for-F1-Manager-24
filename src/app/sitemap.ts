import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/docs", "/docs/methodology", "/docs/data", "/docs/explorer", "/about"].map((p) => ({ url: `${siteUrl()}${p}` }));
}
