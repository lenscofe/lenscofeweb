import { bagWords, typedBagWords } from "@/components/site/story/bag-words";
import { describe, expect, it } from "vitest";
import type { CatalogProduct } from "@/api/types";
import {
  flavourScales,
  pickRelated,
  priceRange,
  productJsonLd,
  roman,
  splitLastWord,
  toJsonLd,
} from "./product";
import { pageNavItems, socialLinks } from "./site";

const details: CatalogProduct["details"] = {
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

function coffee(slug: string, roast: CatalogProduct["roast"], extra: Partial<CatalogProduct> = {}) {
  return {
    id: slug,
    slug,
    name: slug[0].toUpperCase() + slug.slice(1),
    roast,
    region: "Sidama, Ethiopia",
    process: null,
    altitude: null,
    variety: null,
    tagline: "",
    tastingNotes: [],
    description: "",
    imageUrl: null,
    bagColor: "#000000",
    details,
    variants: [],
    fromPriceCents: null,
    ...extra,
  } satisfies CatalogProduct;
}

describe("priceRange", () => {
  it("finds the lowest and highest variant price", () => {
    const variants = [
      { id: "a", sizeGrams: 250, priceCents: 90000, inStock: true },
      { id: "b", sizeGrams: 1000, priceCents: 320000, inStock: false },
      { id: "c", sizeGrams: 500, priceCents: 170000, inStock: true },
    ];
    expect(priceRange(variants)).toEqual({ low: 90000, high: 320000 });
  });
  it("is null without variants", () => {
    expect(priceRange([])).toBeNull();
  });
});

describe("pickRelated", () => {
  const catalog = [
    coffee("yirgacheffe", "light"),
    coffee("guji", "medium"),
    coffee("sidama", "medium"),
    coffee("espresso", "dark"),
    coffee("limu", "medium"),
  ];
  it("puts the same roast first and skips the current coffee", () => {
    expect(pickRelated(catalog, catalog[1]).map((p) => p.slug)).toEqual([
      "sidama",
      "limu",
      "yirgacheffe",
    ]);
  });
  it("fills up with other roasts in catalogue order", () => {
    expect(pickRelated(catalog, catalog[0]).map((p) => p.slug)).toEqual([
      "guji",
      "sidama",
      "espresso",
    ]);
  });
  it("returns fewer when the catalogue is small", () => {
    expect(pickRelated(catalog.slice(0, 2), catalog[0])).toHaveLength(1);
    expect(pickRelated([catalog[0]], catalog[0])).toEqual([]);
  });
});

describe("flavourScales", () => {
  it("hides unset scales and keeps whole steps within 0–5", () => {
    expect(flavourScales({ acidity: 4, body: 0, sweetness: 7 })).toEqual([
      { key: "acidity", label: "Acidity", value: 4 },
      { key: "sweetness", label: "Sweetness", value: 5 },
    ]);
    expect(flavourScales({ acidity: 0, body: 0, sweetness: 0 })).toEqual([]);
  });
});

describe("text helpers", () => {
  it("splits the last word off a headline", () => {
    expect(splitLastWord("Grown high in Gedeo.")).toEqual(["Grown high in ", "Gedeo."]);
    expect(splitLastWord("  Sidama. ")).toEqual(["", "Sidama."]);
  });
  it("writes step numbers as lower-case roman numerals", () => {
    expect([1, 2, 3, 4, 5, 6, 9, 10, 14].map(roman)).toEqual([
      "i",
      "ii",
      "iii",
      "iv",
      "v",
      "vi",
      "ix",
      "x",
      "xiv",
    ]);
  });
});

describe("productJsonLd", () => {
  const product = coffee("guji", "medium", {
    tagline: "Juicy and sweet.",
    description: "Washed in Guji.",
    imageUrl: "https://media.example/guji.jpg",
    details: { ...details, gallery: [{ image: "https://media.example/farm.jpg", alt: "" }] },
    variants: [
      { id: "a", sizeGrams: 250, priceCents: 95000, inStock: false },
      { id: "b", sizeGrams: 1000, priceCents: 340050, inStock: true },
    ],
  });

  it("describes the coffee with an ETB price range", () => {
    const ld = productJsonLd(product, "https://lens.example/beans/guji");
    expect(ld).toMatchObject({
      "@type": "Product",
      name: "Guji",
      description: "Juicy and sweet. Washed in Guji.",
      image: ["https://media.example/guji.jpg", "https://media.example/farm.jpg"],
      brand: { "@type": "Brand", name: "LENS" },
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: "ETB",
        lowPrice: "950.00",
        highPrice: "3400.50",
        offerCount: 2,
        availability: "https://schema.org/InStock",
      },
    });
  });

  it("is out of stock when no size is in stock, and has no offer without sizes", () => {
    const soldOut = {
      ...product,
      variants: product.variants.map((v) => ({ ...v, inStock: false })),
    };
    expect(productJsonLd(soldOut, "u").offers).toMatchObject({
      availability: "https://schema.org/OutOfStock",
    });
    expect(productJsonLd({ ...product, variants: [] }, "u").offers).toBeUndefined();
  });

  it("escapes < so the JSON can't close the script tag", () => {
    expect(toJsonLd({ name: "</script>" })).toBe('{"name":"\\u003c/script>"}');
  });
});

describe("site helpers", () => {
  it("lists menu pages with their nav label, falling back to the title", () => {
    const pages = [
      { slug: "story", title: "Our story", description: "", showInNav: true, navLabel: "Story" },
      { slug: "wholesale", title: "Wholesale", description: "", showInNav: true, navLabel: " " },
      { slug: "terms", title: "Terms", description: "", showInNav: false, navLabel: "" },
    ];
    expect(pageNavItems(pages)).toEqual([
      { href: "/story", label: "Story" },
      { href: "/wholesale", label: "Wholesale" },
    ]);
  });

  it("builds social links only for usernames that are set", () => {
    expect(
      socialLinks({
        telegramUsername: "lens_coffee",
        instagramUsername: "",
        tiktokUsername: "@lens",
      }),
    ).toEqual([
      { name: "Telegram", href: "https://t.me/lens_coffee" },
      { name: "TikTok", href: "https://www.tiktok.com/@lens" },
    ]);
  });
});

describe("bagWords", () => {
  const guji = { name: "Guji.", roastLabel: "Medium roast" };
  it("prints the standard words when staff typed none", () => {
    expect(typedBagWords({ line1: "", storage: " " })).toBeUndefined();
    expect(bagWords(guji)).toMatchObject({
      name: "Guji",
      line1: "100% Arabica coffee",
      line2: "Medium roast · Ethiopian coffee",
      origin: "Ethiopia",
    });
  });
  it("prints what staff typed, and leaves a dashed line off", () => {
    const words = typedBagWords({ name: "Guji Reserve", line2: "-", line1: "" });
    expect(words).toEqual({ name: "Guji Reserve", line2: "-" });
    expect(bagWords({ ...guji, words })).toMatchObject({
      name: "Guji Reserve",
      line1: "100% Arabica coffee",
      line2: "",
    });
  });
});
