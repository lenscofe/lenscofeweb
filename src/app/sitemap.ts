import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { BUILT_IN_SLUGS, getCatalog, getPages } from "@/api/server";
import { publicEnv } from "@/env";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const [products, pages] = await Promise.all([getCatalog(), getPages()]);
  return [
    { url: publicEnv.siteUrl, changeFrequency: "weekly", priority: 1 },
    ...products.map((p) => ({
      url: `${publicEnv.siteUrl}/beans/${p.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...[...new Set([...BUILT_IN_SLUGS, ...pages.map((p) => p.slug)])].map((slug) => ({
      url: `${publicEnv.siteUrl}/${slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
}
