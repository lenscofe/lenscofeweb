"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { SectionContentMap } from "@/api/types";
import { BulkForm } from "@/components/site/bulk-form";
import type { ViewerPose } from "./bag-viewer";
import { washStyle } from "./hooks";
import { CEREMONY_WASH } from "./palette";
import { StoryLoader } from "./story-loader";
import { FlatBag, type StoryStageCoffee } from "./story-stage";
import { useBags3D } from "./use-bags-3d";

const VARS = {
  "--ink": "#ffffff",
  "--soft": "rgb(255 255 255 / 0.76)",
  background: CEREMONY_WASH.edge,
} as CSSProperties;

/**
 * /business: the story's fire-lit room, with every coffee standing together, and the bulk order
 * form beside them. Choosing a coffee in the form brings its bag to the front.
 */
export function BusinessStory({
  content,
  coffees,
}: {
  content: SectionContentMap["business"];
  coffees: StoryStageCoffee[];
}) {
  const n = coffees.length;
  const hostRef = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState(-1);
  /** Each bag's way from its place in the group (0) to the front (1), and back a step (-1). */
  const lift = useRef(coffees.map(() => 0));

  const { ready, progress, still, kick } = useBags3D(
    hostRef,
    coffees,
    ({ width: w, height: h, dt, time, calm, pointer }) => {
      const spread = n > 1 ? Math.min(0.46, 1.5 / (n - 1)) : 0;
      const size = Math.min(h * 0.8, (w * 0.94) / (0.72 + spread * (n - 1)));
      return coffees.map((_, i): ViewerPose => {
        const to = chosen < 0 ? 0 : i === chosen ? 1 : -1;
        lift.current[i] += (to - lift.current[i]) * (calm ? 1 : 1 - Math.exp(-dt * 7));
        const front = Math.max(0, lift.current[i]);
        const back = Math.max(0, -lift.current[i]);
        // The middle ones stand forward, like people in a group photo.
        const side = i - (n - 1) / 2;
        const sway = calm ? 0 : Math.sin(time / 1.8 + i * 1.9) * 0.04;
        const x = side * spread * size;
        return {
          x: x * (1 - front * 0.75),
          y: -h * 0.02 - Math.abs(side) * size * -0.03 + front * size * 0.03,
          z: 60 - Math.abs(side) * 110 - i * 8 + front * 320 - back * 60,
          size: size * (1 + front * 0.08 - back * 0.08),
          rx: 0.05 - pointer.y * 0.03,
          ry: (-side * 0.16 - 0.06) * (1 - front) + front * -0.2 + sway + pointer.x * 0.1,
          rz: -side * 0.015,
        };
      });
    },
  );
  useEffect(() => kick(), [kick, chosen]);

  return (
    <section
      aria-labelledby="business-title"
      style={VARS}
      className="relative overflow-hidden text-(--ink)"
    >
      <div aria-hidden className="absolute inset-0" style={washStyle(CEREMONY_WASH)} />
      {/* The fire's light, behind the bags. */}
      <div
        aria-hidden
        className="pointer-events-none absolute top-[34%] left-1/2 aspect-square w-[130%] -translate-x-1/2 -translate-y-1/2 opacity-45 mix-blend-screen md:top-[62%] md:left-1/4 md:w-[72%]"
        style={{
          background: `radial-gradient(closest-side, ${CEREMONY_WASH.glow} 0%, transparent 100%)`,
        }}
      />
      <div aria-hidden className="story-grain pointer-events-none absolute inset-0" />

      <div className="container-lens relative grid gap-x-14 pt-10 pb-16 md:min-h-[calc(100svh-3rem)] md:grid-cols-2 md:py-10 lg:gap-x-20">
        <div className="flex min-w-0 flex-col">
          {content.eyebrow && (
            <p className="text-[15px] font-medium text-(--soft) md:text-[17px]">
              {content.eyebrow}
            </p>
          )}
          <h1
            id="business-title"
            className="mt-3 text-[clamp(54px,min(7.4vw,13svh),118px)] leading-[0.88] font-extrabold tracking-[-0.06em] text-balance"
          >
            {content.title}
          </h1>
          {content.text && (
            <p className="mt-5 max-w-[36ch] text-[clamp(18px,1.6vw,22px)] leading-snug font-medium">
              {content.text}
            </p>
          )}
          {n > 0 && (
            <div className="relative mt-4 h-[min(38svh,320px)] md:h-auto md:min-h-[260px] md:flex-1">
              {still ? (
                <div className="absolute inset-0 flex items-center justify-center gap-3">
                  {coffees.slice(0, 3).map((c) => (
                    <div key={c.slug} className="max-w-[190px] min-w-0 flex-1 max-lg:nth-3:hidden">
                      <FlatBag
                        name={c.name}
                        words={c.product.details.bag}
                        bagColor={c.bagColor}
                        roastLabel={c.roastLabel}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <div
                    ref={hostRef}
                    aria-hidden
                    data-ready={ready}
                    className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}
                  />
                  <StoryLoader ready={ready} progress={progress} />
                </>
              )}
            </div>
          )}
        </div>
        <div className="md:self-center">
          <h2 className="mt-8 text-[clamp(26px,2.6vw,36px)] leading-tight font-bold tracking-[-0.035em] md:mt-0">
            Request a quote
          </h2>
          <BulkForm
            tone="room"
            coffeeNames={coffees.map((c) => c.name)}
            onCoffee={(name) => setChosen(coffees.findIndex((c) => c.name === name))}
          />
        </div>
      </div>
    </section>
  );
}
