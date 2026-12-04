import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { getCatalog } from "@/api/server";
import { publicEnv } from "@/env";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const products = await getCatalog();
  return [
    { url: publicEnv.siteUrl, changeFrequency: "weekly", priority: 1 },
    ...products.map((p) => ({
      url: `${publicEnv.siteUrl}/beans/${p.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
