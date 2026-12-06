import Image from "next/image";
import { Wordmark } from "@/components/brand/glyph";
import { ButtonLink } from "@/components/ui/button";
import type { SectionContentMap } from "@/api/types";
import {
  IMAGE_FLEX,
  imageAspect,
  imageCorners,
  imageStyleProps,
  spacing,
  surface,
} from "@/lib/design";
import { cn } from "@/lib/utils";

type Content = SectionContentMap["hero"];

/** Width of the framed photo in the centred layout. "medium" is the original 420px. */
const CENTERED_WIDTH = {
  small: "w-[min(300px,70%)]",
  medium: "w-[min(420px,80%)]",
  large: "w-[min(560px,88%)]",
  xlarge: "w-[min(760px,94%)]",
} as const;
const CENTERED_SIZES = {
  small: "(min-width: 768px) 300px, 70vw",
  medium: "(min-width: 768px) 420px, 80vw",
  large: "(min-width: 768px) 560px, 88vw",
  xlarge: "(min-width: 768px) 760px, 94vw",
} as const;

/**
 * Headline size: the original clamp, times the admin's headline size, but never wider than its
 * column (17cqi ≈ a 12-letter word like "Yirgacheffe.") so big sizes can't run under the photo.
 * The cap never goes below the original size, so the default headline is unchanged on any phone.
 */
const TITLE =
  "text-[min(calc(clamp(52px,9vw,96px)*var(--hs,1)),max(17cqi,clamp(52px,9vw,96px)))] leading-none font-bold tracking-[-0.045em] break-words";

export function HeroSection({ content, imageUrl }: { content: Content; imageUrl: string | null }) {
  if (content.layout === "cover" && imageUrl)
    return <CoverHero content={content} imageUrl={imageUrl} />;
  if (content.layout === "split") return <SplitHero content={content} imageUrl={imageUrl} />;
  return <CenteredHero content={content} imageUrl={imageUrl} />;
}

function Text({ content, left }: { content: Content; left?: boolean }) {
  return (
    <>
      {content.eyebrow && (
        <p className="text-accent mb-2 text-[17px] font-semibold md:text-[21px]">
          {content.eyebrow}
        </p>
      )}
      <h1 className={TITLE}>{content.title}</h1>
      {content.subtitle && (
        <p
          className={cn(
            "text-ash mt-3.5 max-w-[640px] text-[21px] leading-tight font-medium md:text-[28px]",
            !left && "mx-auto",
          )}
        >
          {content.subtitle}
        </p>
      )}
      <div className={cn("sec-actions mt-7 flex flex-wrap gap-3.5", !left && "justify-center")}>
        {content.primaryLabel && (
          <ButtonLink href={content.primaryHref || "#beans"}>{content.primaryLabel}</ButtonLink>
        )}
        {content.secondaryLabel && (
          <ButtonLink href={content.secondaryHref || "#beans"} variant="outline">
            {content.secondaryLabel}
          </ButtonLink>
        )}
      </div>
    </>
  );
}

/** Original layout: centred text above a photo frame that sits on the bottom edge. */
function CenteredHero({ content, imageUrl }: { content: Content; imageUrl: string | null }) {
  const { design, imageStyle } = content;
  const img = imageStyleProps(imageStyle);
  const flush = imageStyle.shape !== "circle";
  const left = design.align === "left";
  return (
    <section
      className={cn(
        "overflow-hidden px-5 text-center",
        surface(design, "bg-[radial-gradient(60%_50%_at_50%_78%,#4A2414_0%,#000_70%)]"),
        spacing(design, "pt-14 md:pt-24", "t"),
        !flush && "pb-14 md:pb-20",
      )}
    >
      <div className={cn("sec-head @container", left && "text-left")}>
        <Text content={content} left={left} />
      </div>
      <div
        className={cn(
          "relative mx-auto mt-12 overflow-hidden bg-[linear-gradient(180deg,#2A1A12,#120B07)] md:mt-16",
          imageAspect(imageStyle, "aspect-[3/4]"),
          CENTERED_WIDTH[imageStyle.size],
          imageCorners(imageStyle, "rounded-t-[28px]", true),
          flush && "border border-b-0 border-white/8",
        )}
      >
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt={content.title}
            fill
            priority
            sizes={CENTERED_SIZES[imageStyle.size]}
            className={img.className}
            style={img.style}
          />
        ) : (
          <div className="text-mist flex h-full items-center justify-center">
            <Wordmark className="text-[clamp(22px,6vw,34px)]" />
          </div>
        )}
      </div>
    </section>
  );
}

/** Text on one side, photo on the other; stacks on phones. */
function SplitHero({ content, imageUrl }: { content: Content; imageUrl: string | null }) {
  const { design, imageStyle } = content;
  const img = imageStyleProps(imageStyle);
  const center = design.align === "center";
  return (
    <section
      className={cn(
        "overflow-hidden",
        surface(design, "bg-[radial-gradient(60%_60%_at_75%_60%,#3A1C10_0%,#000_70%)]"),
        spacing(design, "py-16 md:py-24"),
      )}
    >
      <div className="container-lens flex flex-wrap items-center gap-10 md:gap-16">
        <div
          className={cn("sec-head @container min-w-0 flex-[1_1_420px]", center && "text-center")}
        >
          <Text content={content} left={!center} />
        </div>
        <div
          className={cn(
            "relative min-w-0 overflow-hidden bg-[linear-gradient(180deg,#2A1A12,#120B07)]",
            IMAGE_FLEX[imageStyle.size],
            imageAspect(imageStyle, "aspect-[4/5]"),
            imageCorners(imageStyle, "rounded-[28px]"),
          )}
        >
          {imageUrl ? (
            <Image
              src={imageUrl}
              alt={content.title}
              fill
              priority
              sizes="(min-width: 768px) 50vw, 100vw"
              className={img.className}
              style={img.style}
            />
          ) : (
            <div className="text-mist flex h-full items-center justify-center">
              <Wordmark className="text-[clamp(22px,6vw,34px)]" />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/** The photo fills the section, with the text over a darkening layer. */
function CoverHero({ content, imageUrl }: { content: Content; imageUrl: string }) {
  const { design, imageStyle } = content;
  const left = design.align === "left";
  return (
    <section
      className={cn(
        "text-mist relative isolate flex min-h-[min(92svh,960px)] items-end overflow-hidden bg-black",
        spacing(design, "py-16 md:py-24"),
      )}
    >
      <Image
        src={imageUrl}
        alt=""
        fill
        priority
        sizes="100vw"
        className="-z-20 object-cover"
        style={{ objectPosition: `${imageStyle.focusX}% ${imageStyle.focusY}%` }}
      />
      <div
        aria-hidden
        className="absolute inset-0 -z-10"
        style={{
          background: `linear-gradient(to top, rgb(0 0 0 / ${Math.min(imageStyle.overlay + 35, 95)}%), rgb(0 0 0 / ${imageStyle.overlay}%) 55%, rgb(0 0 0 / ${Math.max(imageStyle.overlay - 15, 0)}%))`,
        }}
      />
      <div className="container-lens">
        <div className={cn("sec-head @container", !left && "text-center")}>
          <Text content={content} left={left} />
        </div>
      </div>
    </section>
  );
}
