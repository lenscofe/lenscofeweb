"use client";

import { useState } from "react";
import type { SectionContentMap } from "@/api/types";
import { spacing, surface } from "@/lib/design";
import { cn } from "@/lib/utils";

const ROASTS = {
  Light: {
    note: "For pour-over and filter. The most origin character in the cup.",
    specs: ["Bright", "Floral", "Filter", "Yirgacheffe"],
  },
  Medium: {
    note: "The all-rounder. Sweet and balanced, from French press to moka pot.",
    specs: ["Balanced", "Sweet", "Any brewer", "Guji · Sidama"],
  },
  Dark: {
    note: "Built for espresso and milk drinks. Rich, bold and heavy-bodied.",
    specs: ["Low", "Chocolatey", "Espresso", "House blend"],
  },
} as const;
const LABELS = ["Acidity", "Flavour", "Best for", "Try"];
type Roast = keyof typeof ROASTS;

export function RoastCompareSection({ content }: { content: SectionContentMap["roast_compare"] }) {
  const [roast, setRoast] = useState<Roast>("Medium");
  const data = ROASTS[roast];
  return (
    <section
      id="roast"
      className={cn(
        "scroll-mt-12 px-5 text-center",
        surface(content.design, "bg-ink"),
        spacing(content.design, "py-20 md:py-30"),
      )}
    >
      <h2 className="reveal mx-auto max-w-3xl text-[calc(clamp(36px,6vw,64px)*var(--hs,1))] leading-[1.05] font-bold tracking-[-0.04em]">
        {content.title}
      </h2>
      <div
        role="group"
        aria-label="Roast level"
        className="bg-graphite mt-8 inline-flex rounded-full p-1 md:mt-10"
      >
        {(Object.keys(ROASTS) as Roast[]).map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={r === roast}
            onClick={() => setRoast(r)}
            className={`min-h-11 rounded-full px-6 text-[15px] font-medium transition-colors md:px-7 ${r === roast ? "bg-mist text-graphite" : "text-ash hover:text-mist"}`}
          >
            {r}
          </button>
        ))}
      </div>
      <dl className="mx-auto mt-10 grid max-w-[960px] grid-cols-2 gap-x-4 gap-y-7 md:mt-14 md:grid-cols-4 md:gap-10">
        {data.specs.map((value, i) => (
          <div key={LABELS[i]} className="flex flex-col-reverse">
            <dt className="text-ash mt-1.5 text-[15px] md:text-[17px]">{LABELS[i]}</dt>
            <dd className="text-accent text-3xl font-bold tracking-[-0.03em] md:text-5xl">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <p
        aria-live="polite"
        className="mx-auto mt-8 max-w-[560px] text-[17px] leading-snug md:mt-12 md:text-[21px]"
      >
        {data.note}
      </p>
    </section>
  );
}
