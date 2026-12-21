import type { CatalogProduct, SectionContentMap } from "@/api/types";
import type { BagInfo } from "./bag";
import { typedBagWords } from "./bag-words";
import { smallestBag } from "./print-art";
import type { StoryStageCoffee } from "./story-stage";
import type { ChapterName } from "./timeline";

const ROAST = { light: "Light", medium: "Medium", dark: "Dark" } as const;

/**
 * A coffee as the 3D pages use it, from the shop's own data (nothing is invented): its facts,
 * taste (only when staff filled it in), notes and prices.
 */
export function storyCoffee(p: CatalogProduct): StoryStageCoffee {
  const facts = [
    { label: "Region", value: p.region },
    { label: "Altitude", value: p.altitude ?? "" },
    { label: "Process", value: p.process ?? "" },
    { label: "Variety", value: p.variety ?? "" },
  ]
    .map((f) => ({ ...f, value: f.value.trim() }))
    .filter((f) => f.value !== "");
  const taste = [
    { label: "Acidity", value: p.details.acidity },
    { label: "Body", value: p.details.body },
    { label: "Sweetness", value: p.details.sweetness },
  ];
  return {
    slug: p.slug,
    name: p.name,
    roast: p.roast,
    roastLabel: `${ROAST[p.roast]} roast`,
    tagline: p.tagline.trim(),
    bagColor: p.bagColor,
    notes: p.tastingNotes.map((n) => n.trim()).filter(Boolean),
    facts,
    taste: taste.some((t) => t.value > 0) ? taste : [],
    brewMethods: p.details.brewMethods,
    fromPriceCents: p.fromPriceCents,
    product: p,
  };
}

/** The story's coffees, the one the ring starts on first. */
export function storyCoffees(
  content: SectionContentMap["origin_3d"],
  products: CatalogProduct[],
): StoryStageCoffee[] {
  // The coffees staff picked, in their order (ones no longer on sale drop out); none = all.
  // (If none of the picked coffees is on sale any more, the story shows every coffee rather than
  // nothing.)
  const picked = [...new Set(content.productSlugs ?? [])]
    .map((slug) => products.find((p) => p.slug === slug))
    .filter((p): p is CatalogProduct => p !== undefined);
  const story = picked.length > 0 ? picked : products;
  const start = Math.max(
    0,
    story.findIndex((p) => p.slug === content.productSlug),
  );
  // The chosen coffee first, the rest in order.
  return [...story.slice(start), ...story.slice(0, start)].map(storyCoffee);
}

/** Chapters switched off in the admin. (Saved before these switches existed: all on.) */
export function hiddenChapters(content: SectionContentMap["origin_3d"]): ChapterName[] {
  return (
    [
      ["step", content.chapterStep],
      ["facts", content.chapterFacts],
      ["storm", content.chapterStorm],
      ["brew", content.chapterBrew],
      ["lineup", content.chapterLineup],
    ] as const
  )
    .filter(([, value]) => value === "off")
    .map(([name]) => name);
}

/** What a coffee's bag prints. */
export function bagInfoFor(c: StoryStageCoffee): BagInfo {
  const words = typedBagWords(c.product.details.bag);
  return {
    name: c.name,
    roastLabel: c.roastLabel,
    bagColor: c.bagColor,
    facts: c.facts,
    process: c.product.process ?? "",
    highland: Boolean(c.product.altitude?.trim()),
    brewMethods: c.brewMethods,
    netWeight: smallestBag(c.product),
    ...(words && { words }),
  };
}
