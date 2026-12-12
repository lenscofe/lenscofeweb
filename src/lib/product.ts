import type { CatalogProduct, CatalogVariant, ProductDetails } from "@/api/types";

/** Lowest and highest variant price in santim, or null when the coffee has no sizes. */
export function priceRange(variants: CatalogVariant[]): { low: number; high: number } | null {
  if (variants.length === 0) return null;
  const prices = variants.map((v) => v.priceCents);
  return { low: Math.min(...prices), high: Math.max(...prices) };
}

/**
 * Up to `limit` other coffees to suggest on a product page: same roast first, then the rest,
 * each group in catalogue order.
 */
export function pickRelated(
  products: CatalogProduct[],
  current: Pick<CatalogProduct, "slug" | "roast">,
  limit = 3,
): CatalogProduct[] {
  const others = products.filter((p) => p.slug !== current.slug);
  const same = others.filter((p) => p.roast === current.roast);
  const rest = others.filter((p) => p.roast !== current.roast);
  return [...same, ...rest].slice(0, limit);
}

const SCALES = [
  ["acidity", "Acidity"],
  ["body", "Body"],
  ["sweetness", "Sweetness"],
] as const;

export type FlavourScale = { key: (typeof SCALES)[number][0]; label: string; value: number };

/** Flavour scales that are set, as whole steps of 5. 0 means "not set" and is left out. */
export function flavourScales(
  details: Pick<ProductDetails, "acidity" | "body" | "sweetness">,
): FlavourScale[] {
  return SCALES.map(([key, label]) => ({
    key,
    label,
    value: Math.min(5, Math.max(0, Math.round(details[key] || 0))),
  })).filter((s) => s.value > 0);
}

/** Splits a headline so its last word can be set in the serif italic accent. */
export function splitLastWord(text: string): [head: string, last: string] {
  const trimmed = text.trim();
  const i = trimmed.lastIndexOf(" ");
  return i === -1 ? ["", trimmed] : [trimmed.slice(0, i + 1), trimmed.slice(i + 1)];
}

const ROMAN: [number, string][] = [
  [10, "x"],
  [9, "ix"],
  [5, "v"],
  [4, "iv"],
  [1, "i"],
];

/** 1 → "i", 4 → "iv", 12 → "xii" (step numbers in the brew guide). */
export function roman(n: number): string {
  let out = "";
  let rest = Math.max(0, Math.floor(n));
  for (const [value, numeral] of ROMAN) {
    while (rest >= value) {
      out += numeral;
      rest -= value;
    }
  }
  return out;
}

/** Schema.org Product structured data for a coffee page. Prices are converted from santim to ETB. */
export function productJsonLd(product: CatalogProduct, url: string): Record<string, unknown> {
  const range = priceRange(product.variants);
  const images = [
    product.imageUrl,
    ...product.details.gallery.map((g) => g.image).filter(Boolean),
  ].filter((i): i is string => Boolean(i));
  const description = [product.tagline, product.description].filter(Boolean).join(" ").trim();

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: description || undefined,
    image: images.length ? images : undefined,
    url,
    brand: { "@type": "Brand", name: "LENS" },
    offers: range
      ? {
          "@type": "AggregateOffer",
          priceCurrency: "ETB",
          lowPrice: (range.low / 100).toFixed(2),
          highPrice: (range.high / 100).toFixed(2),
          offerCount: product.variants.length,
          availability: product.variants.some((v) => v.inStock)
            ? "https://schema.org/InStock"
            : "https://schema.org/OutOfStock",
          url,
        }
      : undefined,
  };
}

/** JSON for a <script type="application/ld+json">, safe to inline in HTML. */
export function toJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** The standard LENS recipe, used when a coffee has no brew guide of its own. */
export const DEFAULT_GUIDE = [
  { value: "15 g", label: "Whole beans, ground just before brewing" },
  { value: "250 ml", label: "Water at 93 °C" },
  { value: "0:45", label: "Bloom with 40 ml, then pour slowly" },
  { value: "3:00", label: "Total brew time" },
];
