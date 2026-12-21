import type { ProductDetails } from "@/api/types";

/** The bag's words as staff typed them ("" = the standard one, "-" = left off the bag). */
export type TypedBagWords = Partial<ProductDetails["bag"]>;

/** Only the words staff changed (undefined when none), so an unchanged bag stays the same bag. */
export function typedBagWords(bag: TypedBagWords | undefined): TypedBagWords | undefined {
  const typed = Object.entries(bag ?? {}).filter(([, w]) => w.trim() !== "");
  return typed.length > 0 ? Object.fromEntries(typed) : undefined;
}

/** Every word the bag prints: what staff typed, or the standard ones for this coffee. */
export function bagWords(bag: { name: string; roastLabel: string; words?: TypedBagWords }) {
  const word = (key: keyof ProductDetails["bag"], standard: string) => {
    const typed = bag.words?.[key]?.trim();
    return typed === "-" ? "" : typed || standard;
  };
  return {
    underLogo: word("underLogo", "Coffee"),
    name: word("name", bag.name.trim().replace(/\.+$/, "")),
    line1: word("line1", "100% Arabica coffee"),
    line2: word("line2", `${bag.roastLabel} · Ethiopian coffee`),
    origin: word("origin", "Ethiopia"),
    grown: word("grown", "Highland grown"),
    arabica: word("arabica", "100% Arabica"),
    roasted: word("roasted", "Roasted in Addis"),
    brewTitle: word("brewTitle", "Brewing suggestion"),
    storage: word("storage", "Keep in a cool, dry place. Seal tightly after opening."),
    roastedOn: word("roastedOn", "Roasted on"),
  };
}
