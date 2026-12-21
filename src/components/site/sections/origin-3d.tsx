import type { CatalogProduct, SectionContentMap } from "@/api/types";
import { ArabicaOrigin } from "./arabica-origin";
import { hiddenChapters, storyCoffees } from "../story/coffee-data";
import { DEFAULT_BREW, DEFAULT_STAGE, StoryStage } from "../story/story-stage";

/** Used when the API is older than these fields (they match its defaults). */
const DEFAULT_ORIGIN = {
  eyebrow: "Origin",
  title: "Where Arabica began",
  text: "Arabica coffee comes from the forests of Ethiopia. It is still part of every day here, from the slow buna ceremony to the cup poured for a guest.\n\nLENS roasts 100% Ethiopian Arabica in Addis Ababa, so the cup you pour tastes like the one served at home.",
};

/**
 * The homepage story: every coffee's 3D bag on a turning ring, then the coffee in focus steps
 * out, shows its facts on the back of its bag, stands in a storm of its beans and tasting notes,
 * is brewed in a jebena and poured into a cini, and ends in a lineup to buy from; "Where Arabica
 * began" follows it. Everything shown comes from the coffees themselves, so nothing is invented.
 * Staff choose in the admin which coffees are in it and in what order, which one the ring starts
 * on, which chapters play, and every word the story says.
 */
export function Origin3dSection({
  content,
  products,
}: {
  content: SectionContentMap["origin_3d"];
  products: CatalogProduct[];
}) {
  const coffees = storyCoffees(content, products);
  if (coffees.length === 0) return null;

  return (
    <>
      <StoryStage
        coffees={coffees}
        eyebrow={content.eyebrow}
        title={content.title}
        text={content.text}
        buttonLabel={content.buttonLabel}
        hidden={hiddenChapters(content)}
        stage={{
          words: content.stageWords ?? DEFAULT_STAGE.words,
          line: content.stageLine ?? DEFAULT_STAGE.line,
        }}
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
      {content.chapterOrigin !== "off" && (
        <ArabicaOrigin
          mark={content.stageLine ?? DEFAULT_STAGE.line}
          eyebrow={content.originEyebrow ?? DEFAULT_ORIGIN.eyebrow}
          title={content.originTitle ?? DEFAULT_ORIGIN.title}
          text={content.originText ?? DEFAULT_ORIGIN.text}
        />
      )}
    </>
  );
}
