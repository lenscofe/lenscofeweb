import type { CatalogProduct, SectionContentMap } from "@/api/types";
import { storyCoffee } from "../story/coffee-data";
import { DEFAULT_BREW, StoryStage, type StoryStageCoffee } from "../story/story-stage";
import type { ChapterName } from "../story/timeline";

/**
 * The homepage story: every coffee's 3D bag on a turning ring, then the coffee in focus steps
 * out, shows its facts on the back of its bag, stands in a storm of its beans and tasting notes,
 * is brewed in a jebena and poured into a cini, and ends in a lineup to buy from. Everything shown
 * comes from the coffees themselves, so nothing is invented. Staff choose in the admin which
 * coffees are in it and in what order, which one the ring starts on, which chapters play, and
 * every word the story says.
 */
export function Origin3dSection({
  content,
  products,
}: {
  content: SectionContentMap["origin_3d"];
  products: CatalogProduct[];
}) {
  // The coffees staff picked, in their order (ones no longer on sale drop out); none = all.
  // (If none of the picked coffees is on sale any more, the story shows every coffee rather than
  // nothing.)
  const picked = [...new Set(content.productSlugs ?? [])]
    .map((slug) => products.find((p) => p.slug === slug))
    .filter((p): p is CatalogProduct => p !== undefined);
  const story = picked.length > 0 ? picked : products;
  if (story.length === 0) return null;
  const start = Math.max(
    0,
    story.findIndex((p) => p.slug === content.productSlug),
  );
  // The chosen coffee first, the rest in order.
  const ordered = [...story.slice(start), ...story.slice(0, start)];
  const coffees: StoryStageCoffee[] = ordered.map(storyCoffee);

  // Chapters switched off in the admin. (Saved before these switches existed: all on.)
  const hidden = (
    [
      ["step", content.chapterStep],
      ["facts", content.chapterFacts],
      ["storm", content.chapterStorm],
      ["brew", content.chapterBrew],
      ["lineup", content.chapterLineup],
    ] as const
  )
    .filter(([, value]) => value === "off")
    .map(([name]) => name as ChapterName);

  return (
    <StoryStage
      coffees={coffees}
      eyebrow={content.eyebrow}
      title={content.title}
      text={content.text}
      buttonLabel={content.buttonLabel}
      hidden={hidden}
      brew={{
        eyebrow: content.brewEyebrow ?? DEFAULT_BREW.eyebrow,
        steps: [
          [content.brewWord1, content.brewLine1],
          [content.brewWord2, content.brewLine2],
          [content.brewWord3, content.brewLine3],
        ].map(([word, line], i) => ({
          word: word ?? DEFAULT_BREW.steps[i].word,
          line: line ?? DEFAULT_BREW.steps[i].line,
        })),
      }}
      lineupTitle={content.lineupTitle ?? ""}
    />
  );
}
