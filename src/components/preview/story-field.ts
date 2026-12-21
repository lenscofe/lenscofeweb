import type { CatalogProduct, SectionContentMap } from "@/api/types";
import { hiddenChapters, storyCoffees } from "@/components/site/story/coffee-data";
import {
  BREW_WORDS_AT,
  factLength,
  timeline,
  type ChapterName,
} from "@/components/site/story/timeline";

const CHAPTER_OF: Record<string, ChapterName> = {
  eyebrow: "ring",
  title: "ring",
  text: "ring",
  chapterStep: "step",
  buttonLabel: "step",
  stageWords: "step",
  stageLine: "step",
  chapterFacts: "facts",
  chapterStorm: "storm",
  chapterBrew: "brew",
  brewEyebrow: "brew",
  chapterLineup: "lineup",
  lineupTitle: "lineup",
};

/** Where in the 3D story (screen heights) a field's words show; null = nowhere in particular, or
 * its chapter is switched off. */
export function storyFieldStop(
  field: string,
  content: SectionContentMap["origin_3d"],
  products: CatalogProduct[],
): number | null {
  const brew = /^brew(?:Word|Line)([123])$/.exec(field);
  const name = brew ? "brew" : Object.hasOwn(CHAPTER_OF, field) ? CHAPTER_OF[field] : undefined;
  if (!name) return null;
  const facts = Math.max(0, ...storyCoffees(content, products).map((c) => c.facts.length));
  const tl = timeline(facts, hiddenChapters(content));
  const c = tl.at(name);
  if (c.end <= c.start) return null;
  if (name === "ring") return c.start;
  if (name === "lineup") return c.end;
  if (name === "facts") return c.start + factLength(tl, facts) / 2;
  if (name !== "brew") return (c.start + c.end) / 2;
  const [a, b] = BREW_WORDS_AT;
  const at = [a / 2, (a + b) / 2, (b + 1) / 2][brew ? Number(brew[1]) - 1 : 0];
  return c.start + (c.end - c.start) * at;
}
