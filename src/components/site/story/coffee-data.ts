import type { CatalogProduct } from "@/api/types";
import type { BagInfo } from "./bag";
import { smallestBag } from "./print-art";
import type { StoryStageCoffee } from "./story-stage";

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

/** What a coffee's bag prints. */
export function bagInfoFor(c: StoryStageCoffee): BagInfo {
  return {
    name: c.name,
    roastLabel: c.roastLabel,
    bagColor: c.bagColor,
    facts: c.facts,
    process: c.product.process ?? "",
    highland: Boolean(c.product.altitude?.trim()),
    brewMethods: c.brewMethods,
    netWeight: smallestBag(c.product),
  };
}
