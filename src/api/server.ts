import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import createClient from "openapi-fetch";
import { publicEnv } from "@/env";
import type { paths } from "./schema";
import type { CatalogProduct, LiveSection, PublicOrder, PublicPage, ShopSettings } from "./types";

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

const EMPTY_DETAILS: CatalogProduct["details"] = {
  storyTitle: "",
  producer: "",
  harvest: "",
  acidity: 0,
  body: 0,
  sweetness: 0,
  brewMethods: [],
  brewGuide: [],
  gallery: [],
};

/** Tolerates an API from before coffee details existed, so the site can deploy first. */
function withDetails(p: CatalogProduct): CatalogProduct {
  return { ...p, details: { ...EMPTY_DETAILS, ...(p.details ?? {}) } };
}

export async function getCatalog(): Promise<CatalogProduct[]> {
  "use cache";
  cacheTag(TAGS.catalog);
  cacheLife("hours");
  const { data, response } = await safe("/v1/catalog", api().GET("/v1/catalog"));
  if (!data) throw new ApiUnavailableError("/v1/catalog", response.status);
  return data.products.map(withDetails);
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
  return withDetails(data);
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

/** Published custom pages, for the menu, footer and sitemap. */
export async function getPages(): Promise<PublicPage[]> {
  "use cache";
  cacheTag(TAGS.site);
  cacheLife("days");
  const { data, response } = await safe("/v1/pages", api().GET("/v1/pages"));
  // An API from before custom pages existed has no such route: show no extra pages.
  if (response.status === 404) return [];
  if (!data) throw new ApiUnavailableError("/v1/pages", response.status);
  return data.pages;
}

/** A published custom page and its sections, or null when it doesn't exist or isn't published. */
export async function getPage(
  slug: string,
): Promise<{ page: PublicPage; sections: LiveSection[] } | null> {
  "use cache";
  cacheTag(TAGS.site);
  cacheLife("days");
  // "home" is the homepage's content, served at "/", not a custom page.
  if (slug === "home") return null;
  const { data, response } = await safe(
    "/v1/pages/{page}",
    api().GET("/v1/pages/{page}", { params: { path: { page: slug } } }),
  );
  if (response.status === 404) return null;
  if (!data) throw new ApiUnavailableError("/v1/pages/{page}", response.status);
  return data.page ? { page: data.page, sections: data.sections } : null;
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
