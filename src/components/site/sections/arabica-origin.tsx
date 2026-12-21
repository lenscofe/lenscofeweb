import { Fragment } from "react";
import { Wordmark } from "@/components/brand/glyph";

/**
 * "Where Arabica began": the short origin story that closes the homepage's 3D story. The gold
 * mark stands on the ceremony's warm brown (as in the footer), the words on cream beside it.
 */
export function ArabicaOrigin({
  mark,
  eyebrow,
  title,
  text,
}: {
  /** The line under the gold mark. */
  mark: string;
  eyebrow: string;
  title: string;
  /** An empty line starts a new paragraph. */
  text: string;
}) {
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim());
  return (
    <section
      id="origin"
      aria-labelledby="origin-title"
      className="scroll-mt-12 bg-[#f4ece0] text-[#1f140d]"
    >
      <div className="container-lens grid items-center gap-10 py-16 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-16 md:py-28">
        <div
          aria-hidden
          className="relative isolate grid aspect-[4/3] place-items-center overflow-hidden bg-[radial-gradient(120%_90%_at_30%_10%,#5a321c_0%,#2a170d_48%,#120905_100%)] text-[#c8a96a] md:aspect-[4/5]"
        >
          <div className="story-grain pointer-events-none absolute inset-0 -z-10" />
          <div className="flex flex-col items-center gap-6">
            <Wordmark className="text-[clamp(44px,6vw,84px)]" />
            <span className="h-px w-24 bg-current/50" />
            <span className="px-6 text-center font-serif text-[clamp(20px,2vw,27px)] text-[#e7d3a3]">
              {mark}
            </span>
          </div>
        </div>
        <div className="min-w-0">
          {eyebrow && <p className="text-[15px] font-semibold text-[#8a5a24]">{eyebrow}</p>}
          <h2
            id="origin-title"
            className="mt-3 font-serif text-[clamp(44px,6.2vw,88px)] leading-[0.98] tracking-[-0.02em] text-balance"
          >
            {title}
          </h2>
          <div className="mt-6 max-w-[54ch] space-y-4 text-[17px] leading-relaxed text-[#5b4a3d] md:mt-8 md:text-[19px]">
            {paragraphs.map((p, i) => (
              <Fragment key={i}>
                {/* (The space keeps the whole text findable by the live preview.) */}
                <p>{p}</p>{" "}
              </Fragment>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
