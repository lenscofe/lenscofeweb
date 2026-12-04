import type { MetadataRoute } from "next";
import { publicEnv } from "@/env";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api", "/bag", "/order"] }],
    sitemap: `${publicEnv.siteUrl}/sitemap.xml`,
  };
}
