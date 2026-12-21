import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import createClient from "openapi-fetch";
import { publicEnv } from "@/env";
import type { paths } from "./schema";
import type { ImageStyle, SectionDesign } from "@/lib/design";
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
  bag: {
    underLogo: "",
    name: "",
    line1: "",
    line2: "",
    origin: "",
    grown: "",
    arabica: "",
    roasted: "",
    brewTitle: "",
    storage: "",
    roastedOn: "",
  },
};

/** Tolerates an API from before coffee details existed, so the site can deploy first. */
function withDetails(p: CatalogProduct): CatalogProduct {
  return { ...p, details: { ...EMPTY_DETAILS, ...(p.details ?? {}) } };
}

/* An API from before the design controls and footer settings existed sends sections without
   `design`/`imageStyle` and settings without `footer`. Fill the same defaults the API uses, so the
   site can deploy first and still render the original look. */
const DEFAULT_DESIGN: SectionDesign = {
  background: "auto",
  backgroundImage: null,
  overlay: 55,
  spacing: "auto",
  align: "auto",
  headingSize: "auto",
  animation: "auto",
  anchor: "",
  hideOn: "none",
};
const DEFAULT_IMAGE_STYLE: ImageStyle = {
  focusX: 50,
  focusY: 50,
  fit: "cover",
  size: "medium",
  shape: "auto",
  corners: "auto",
  overlay: 45,
};
const IMAGE_STYLE_TYPES = new Set<LiveSection["type"]>([
  "hero",
  "banner",
  "text_image",
  "telegram",
]);

function withDesign(section: LiveSection): LiveSection {
  const c = section.content as Record<string, unknown>;
  const content: Record<string, unknown> = {
    ...c,
    design: { ...DEFAULT_DESIGN, ...((c.design as object | undefined) ?? {}) },
  };
  if (IMAGE_STYLE_TYPES.has(section.type))
    content.imageStyle = {
      ...DEFAULT_IMAGE_STYLE,
      ...((c.imageStyle as object | undefined) ?? {}),
    };
  if (section.type === "gallery") {
    content.layout ??= "grid";
    content.columns ??= "3";
    content.shape ??= "square";
    content.images = ((c.images as object[] | undefined) ?? []).map((i) => ({
      focusX: 50,
      focusY: 50,
      ...i,
    }));
  }
  return { ...section, content } as LiveSection;
}

/** Defaults filled in, and a link name used twice kept only on the first section (ids must be unique). */
function prepareSections(sections: LiveSection[]): LiveSection[] {
  const seen = new Set<string>();
  return sections.map((raw) => {
    const section = withDesign(raw);
    const anchor = section.content.design.anchor;
    if (!anchor) return section;
    if (!seen.has(anchor)) {
      seen.add(anchor);
      return section;
    }
    const design = { ...section.content.design, anchor: "" };
    return { ...section, content: { ...section.content, design } } as LiveSection;
  });
}

const DEFAULT_FOOTER: ShopSettings["footer"] = {
  headline: "Fresh Ethiopian coffee,\nroasted in Addis Ababa.",
  text: "Whole-bean Ethiopian coffee, roasted in Addis Ababa. Whole beans only. Never pre-ground.",
  buttonLabel: "Order on Telegram",
  buttonHref: "",
  showOpenNow: true,
  columns: [
    {
      title: "Shop",
      links: [
        { label: "Beans", href: "/#beans" },
        { label: "Compare roasts", href: "/#roast" },
        { label: "Business", href: "/#business" },
        { label: "Visit", href: "/#visit" },
        { label: "Your bag", href: "/bag" },
      ],
    },
  ],
  showPages: true,
  showSocials: true,
  bigWordmark: true,
  note: "Roasted in Ethiopia.",
};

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
  return prepareSections(data.sections);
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

/**
 * Pages the menu always links to. Each shows one homepage section on its own: as staff published
 * it when it is on the homepage, else with the wording the API gives a new one. A custom page staff
 * make at the same address replaces it.
 */
const BUILT_IN_PAGES: Record<
  string,
  { title: string; description: string; section: LiveSection["type"]; content: object }
> = {
  roasts: {
    title: "Compare roasts",
    description: "Light, medium or dark: which LENS roast suits how you brew.",
    section: "roast_compare",
    content: { title: "Which roast is right for you?" },
  },
  business: {
    title: "LENS for Business",
    description: "Bulk coffee orders from 5 kg for cafés, offices and resellers.",
    section: "business",
    content: {
      eyebrow: "LENS for Business",
      title: "Your café. Our beans.",
      text: "Bulk orders from 5kg for cafés, offices and resellers.",
    },
  },
};
export const BUILT_IN_SLUGS = Object.keys(BUILT_IN_PAGES);

/** A custom page, or one of the built-in ones the menu links to; null when there is neither. */
export async function getSitePage(
  slug: string,
): Promise<{ page: PublicPage; sections: LiveSection[]; builtIn?: true } | null> {
  const custom = await getPage(slug);
  if (custom || !Object.hasOwn(BUILT_IN_PAGES, slug)) return custom;
  const { title, description, section: type, content } = BUILT_IN_PAGES[slug];
  const published = (await getHomeSections()).find((s) => s.type === type);
  return {
    page: { slug, title, description, showInNav: false, navLabel: "" },
    sections: [published ?? withDesign({ id: slug, type, content } as LiveSection)],
    builtIn: true,
  };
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
  return data.page ? { page: data.page, sections: prepareSections(data.sections) } : null;
}

export async function getShopSettings(): Promise<ShopSettings> {
  "use cache";
  cacheTag(TAGS.settings);
  cacheLife("days");
  const { data, response } = await safe("/v1/settings", api().GET("/v1/settings"));
  if (!data) throw new ApiUnavailableError("/v1/settings", response.status);
  return { ...data, footer: { ...DEFAULT_FOOTER, ...(data.footer ?? {}) } };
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
