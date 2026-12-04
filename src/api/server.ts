import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import createClient from "openapi-fetch";
import { publicEnv } from "@/env";
import type { paths } from "./schema";
import type { CatalogProduct, LiveSection, PublicOrder, ShopSettings } from "./types";

/**
 * Server-side reads from the LENS API.
 *
 * Catalogue, homepage and settings are cached in memory with tags. The API calls
 * POST /api/revalidate when staff change something (or stock changes), so the site
 * updates within a second while serving every visitor from cache.
 *
 * API_URL is read at request time (runtime env), so in Docker it can point at the internal
 * address (http://api:4000) while browsers use NEXT_PUBLIC_API_URL.
 */
export const TAGS = {
  catalog: "catalog",
  site: "site-content",
  settings: "shop-settings",
} as const;

export class ApiUnavailableError extends Error {
  constructor(path: string, detail: unknown) {
    super(
      `LENS API request failed: ${path} (${detail instanceof Error ? detail.message : String(detail)})`,
    );
    this.name = "ApiUnavailableError";
  }
}

function api() {
  return createClient<paths>({
    baseUrl: (process.env.API_URL || publicEnv.apiUrl).replace(/\/$/, ""),
    // Our own cache layer ("use cache") decides freshness; don't let fetch cache too.
    fetch: (req) => fetch(req, { cache: "no-store", signal: AbortSignal.timeout(8_000) }),
  });
}

/** Network failures and timeouts become ApiUnavailableError (rendered by the error page). */
async function safe<T>(path: string, request: Promise<T>): Promise<T> {
  try {
    return await request;
  } catch (err) {
    throw new ApiUnavailableError(path, err);
  }
}

export async function getCatalog(): Promise<CatalogProduct[]> {
  "use cache";
  cacheTag(TAGS.catalog);
  cacheLife("hours");
  const { data, response } = await safe("/v1/catalog", api().GET("/v1/catalog"));
  if (!data) throw new ApiUnavailableError("/v1/catalog", response.status);
  return data.products;
}

export async function getProductBySlug(slug: string): Promise<CatalogProduct | null> {
  "use cache";
  cacheTag(TAGS.catalog);
  cacheLife("hours");
  const { data, response } = await safe(
    "/v1/products/{slug}",
    api().GET("/v1/products/{slug}", { params: { path: { slug } } }),
  );
  if (response.status === 404) return null;
  if (!data) throw new ApiUnavailableError("/v1/products/{slug}", response.status);
  return data;
}

export async function getHomeSections(): Promise<LiveSection[]> {
  "use cache";
  cacheTag(TAGS.site);
  cacheLife("days");
  const { data, response } = await safe(
    "/v1/pages/{page}",
    api().GET("/v1/pages/{page}", { params: { path: { page: "home" } } }),
  );
  if (!data) throw new ApiUnavailableError("/v1/pages/home", response.status);
  return data.sections;
}

export async function getShopSettings(): Promise<ShopSettings> {
  "use cache";
  cacheTag(TAGS.settings);
  cacheLife("days");
  const { data, response } = await safe("/v1/settings", api().GET("/v1/settings"));
  if (!data) throw new ApiUnavailableError("/v1/settings", response.status);
  return data;
}

/** Never cached: customers refresh this page to follow their order. */
export async function getPublicOrder(code: string): Promise<PublicOrder | null> {
  const { data, response } = await safe(
    "/v1/orders/{code}",
    api().GET("/v1/orders/{code}", { params: { path: { code } } }),
  );
  if (response.status === 404) return null;
  if (!data) throw new ApiUnavailableError("/v1/orders/{code}", response.status);
  return data;
}
