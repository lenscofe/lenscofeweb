import Image from "next/image";
import { ButtonLink } from "@/components/ui/button";
import type { SectionContentMap } from "@/api/types";
import type { ShopSettings } from "@/api/types";
import {
  IMAGE_FLEX,
  imageAspect,
  imageCorners,
  imageStyleProps,
  pickedDark,
  spacing,
  surface,
} from "@/lib/design";
import { cn } from "@/lib/utils";

const BANNER_TONES = {
  dark: "bg-graphite text-mist",
  light: "bg-paper text-graphite",
  accent: "bg-accent text-ink",
  gold: "bg-[radial-gradient(55%_80%_at_70%_50%,#2A1E14,#070707_70%)] text-mist",
} as const;

export function BannerSection({
  content,
  imageUrl,
}: {
  content: SectionContentMap["banner"];
  imageUrl: string | null;
}) {
  const gold = content.tone === "gold";
  const { design, imageStyle } = content;
  const img = imageStyleProps(imageStyle);
  return (
    <section
      className={cn(
        "px-5",
        spacing(design, "py-20 md:py-28"),
        surface(design, BANNER_TONES[content.tone]),
      )}
    >
      <div
        className={cn(
          "reveal mx-auto flex max-w-[1100px] flex-wrap items-center gap-12",
          imageUrl && content.imageSide === "left" && "flex-row-reverse",
        )}
      >
        <div className="min-w-0 flex-[1_1_420px]">
          {content.eyebrow && (
            <p className={cn("eyebrow", gold ? "text-gold" : "opacity-70")}>{content.eyebrow}</p>
          )}
          <h2
            className={cn(
              "mt-3 text-[calc(clamp(40px,6vw,72px)*var(--hs,1))] leading-[0.98] tracking-[-0.03em]",
              gold ? "font-serif" : "font-bold",
            )}
          >
            {content.title}
          </h2>
          {content.text && (
            <p className="mt-5 max-w-[520px] text-[19px] leading-relaxed opacity-75">
              {content.text}
            </p>
          )}
          {content.buttonLabel && content.buttonHref && (
            <ButtonLink
              href={content.buttonHref}
              className={cn("mt-7", gold && "bg-gold hover:bg-gold-light")}
              variant={content.tone === "accent" && !pickedDark(design) ? "dark" : "accent"}
            >
              {content.buttonLabel}
            </ButtonLink>
          )}
        </div>
        {imageUrl && (
          <div
            className={cn(
              "relative min-w-0 overflow-hidden",
              imageAspect(imageStyle, "aspect-[4/5]"),
              imageStyle.size === "medium" ? "flex-[1_1_360px]" : IMAGE_FLEX[imageStyle.size],
              imageCorners(imageStyle, "rounded-3xl"),
            )}
          >
            <Image
              src={imageUrl}
              alt=""
              fill
              sizes="(min-width: 768px) 600px, 90vw"
              className={img.className}
              style={img.style}
            />
          </div>
        )}
      </div>
    </section>
  );
}

export function TextImageSection({
  content,
  imageUrl,
}: {
  content: SectionContentMap["text_image"];
  imageUrl: string | null;
}) {
  const { design, imageStyle } = content;
  const img = imageStyleProps(imageStyle);
  return (
    <section className={surface(design, "bg-ink") || undefined}>
      <div
        className={cn(
          "container-lens reveal flex flex-wrap items-center gap-14",
          spacing(design, "py-20 md:py-28"),
          content.imageSide === "right" && "flex-row-reverse",
        )}
      >
        <div
          className={cn(
            "relative min-w-0 overflow-hidden bg-[#3F5A3A]",
            imageAspect(imageStyle, "aspect-[4/3]"),
            IMAGE_FLEX[imageStyle.size],
            imageCorners(imageStyle, "rounded-3xl"),
          )}
        >
          {imageUrl && (
            <Image
              src={imageUrl}
              alt=""
              fill
              sizes="(min-width: 768px) 700px, 90vw"
              className={img.className}
              style={img.style}
            />
          )}
        </div>
        <div className="min-w-0 flex-[1_1_420px]">
          {content.eyebrow && <p className="eyebrow text-ash">{content.eyebrow}</p>}
          <h2 className="mt-4 text-[calc(clamp(36px,5vw,52px)*var(--hs,1))] leading-none font-bold tracking-[-0.04em]">
            {content.title}
          </h2>
          {content.body && (
            <p className="text-ash mt-5 max-w-[480px] text-[17px] leading-relaxed whitespace-pre-line">
              {content.body}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

const GALLERY_COLUMNS = {
  "2": "grid-cols-2",
  "3": "grid-cols-2 md:grid-cols-3",
  "4": "grid-cols-2 md:grid-cols-4",
} as const;
const GALLERY_SIZES = {
  "2": "50vw",
  "3": "(min-width: 768px) 33vw, 50vw",
  "4": "(min-width: 768px) 25vw, 50vw",
} as const;
const GALLERY_SHAPES = {
  square: "aspect-square",
  portrait: "aspect-[4/5]",
  landscape: "aspect-[4/3]",
  wide: "aspect-[16/9]",
} as const;
/** Strip tiles: fixed height, width from the shape. */
const STRIP_WIDTHS = {
  square: "w-[72vw] sm:w-[340px]",
  portrait: "w-[64vw] sm:w-[300px]",
  landscape: "w-[80vw] sm:w-[440px]",
  wide: "w-[86vw] sm:w-[560px]",
} as const;

export function GallerySection({
  content,
  images,
}: {
  content: SectionContentMap["gallery"];
  images: { url: string; alt: string; focusX: number; focusY: number }[];
}) {
  if (images.length === 0) return null;
  const { design } = content;
  const shape = GALLERY_SHAPES[content.shape];
  const tile = (img: (typeof images)[number], i: number, className: string, sizes: string) => (
    <div key={i} className={cn("bg-graphite relative overflow-hidden rounded-2xl", className)}>
      <Image
        src={img.url}
        alt={img.alt}
        fill
        sizes={sizes}
        className="object-cover"
        style={{ objectPosition: `${img.focusX}% ${img.focusY}%` }}
      />
    </div>
  );
  return (
    <section className={cn(surface(design, "bg-ink"), spacing(design, "py-20"))}>
      <div className={cn("reveal", content.layout === "strip" ? "" : "container-lens")}>
        {content.title && (
          <h2
            className={cn(
              "sec-head mb-10 text-center text-[calc(clamp(32px,5vw,52px)*var(--hs,1))] font-bold tracking-[-0.04em]",
              content.layout === "strip" && "container-lens",
            )}
          >
            {content.title}
          </h2>
        )}
        {content.layout === "strip" ? (
          // Focusable so keyboard users can scroll the row with the arrow keys (it has no links).
          <div
            tabIndex={0}
            role="region"
            aria-label={content.title || "Photos"}
            className="flex snap-x snap-mandatory [scrollbar-width:none] gap-3 overflow-x-auto px-[max(1.25rem,calc((100vw_-_1240px)/2_+_2rem))] pb-2"
          >
            {images.map((img, i) =>
              tile(img, i, cn("shrink-0 snap-start", shape, STRIP_WIDTHS[content.shape]), "560px"),
            )}
          </div>
        ) : content.layout === "mosaic" ? (
          <div className={cn("grid grid-flow-dense gap-3", GALLERY_COLUMNS[content.columns])}>
            {images.map((img, i) =>
              i === 0
                ? tile(img, i, cn("col-span-2 row-span-2", shape), "(min-width: 768px) 66vw, 100vw")
                : tile(img, i, shape, GALLERY_SIZES[content.columns]),
            )}
          </div>
        ) : (
          <div className={cn("grid gap-3", GALLERY_COLUMNS[content.columns])}>
            {images.map((img, i) => tile(img, i, shape, GALLERY_SIZES[content.columns]))}
          </div>
        )}
      </div>
    </section>
  );
}

/** The phone frame; "medium" is the original size. */
const PHONE_SIZES = {
  small: "h-[200px] w-[170px] md:h-[240px] md:w-[190px]",
  medium: "h-[260px] w-[220px] md:h-[300px] md:w-[240px]",
  large: "h-[320px] w-[260px] md:h-[380px] md:w-[300px]",
  xlarge: "h-[380px] w-[300px] md:h-[460px] md:w-[340px]",
} as const;

export function TelegramSection({
  content,
  botUsername,
  imageUrl,
}: {
  content: SectionContentMap["telegram"];
  botUsername: string | undefined;
  imageUrl: string | null;
}) {
  const href = botUsername ? `https://t.me/${botUsername}?startapp` : "#";
  const { design, imageStyle } = content;
  const img = imageStyleProps(imageStyle);
  return (
    <section
      id="telegram"
      className={cn(
        "flex scroll-mt-12 flex-col items-center overflow-hidden px-5 text-center",
        surface(design, "bg-graphite"),
        spacing(design, "pt-16 md:pt-20", "t"),
      )}
    >
      <p className="text-accent text-[15px] font-semibold md:text-[17px]">{content.eyebrow}</p>
      <h2 className="mt-2 text-[calc(clamp(36px,5vw,48px)*var(--hs,1))] font-bold tracking-[-0.035em]">
        {content.title}
      </h2>
      {content.text && <p className="text-ash mt-3 text-[17px] md:text-[19px]">{content.text}</p>}
      <a href={href} className="text-accent mt-5 text-[17px] hover:underline">
        {content.buttonLabel} <span aria-hidden>›</span>
      </a>
      <div
        className={cn(
          "border-smoke bg-ink relative mt-10 overflow-hidden rounded-t-[40px] border-8 border-b-0",
          PHONE_SIZES[imageStyle.size],
        )}
      >
        {imageUrl && (
          <Image
            src={imageUrl}
            alt=""
            fill
            sizes="340px"
            className={img.className}
            style={img.style}
          />
        )}
      </div>
    </section>
  );
}

export function FaqSection({ content }: { content: SectionContentMap["faq"] }) {
  if (content.items.length === 0) return null;
  const { design } = content;
  return (
    <section
      className={cn("px-5", surface(design, "bg-mist text-graphite"), spacing(design, "py-20"))}
    >
      <div className="reveal mx-auto max-w-[760px]">
        {content.title && (
          <h2 className="sec-head mb-8 text-[calc(clamp(32px,5vw,48px)*var(--hs,1))] font-bold tracking-[-0.04em]">
            {content.title}
          </h2>
        )}
        <div className="divide-silver border-silver divide-y border-y">
          {content.items.map((item, i) => (
            <details key={i} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[19px] font-semibold">
                {item.q}
                <span
                  aria-hidden
                  className="text-fog text-2xl transition-transform group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="text-fog mt-3 text-[17px] leading-relaxed whitespace-pre-line">
                {item.a}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function VisitSection({
  content,
  settings,
}: {
  content: SectionContentMap["visit"];
  settings: ShopSettings;
}) {
  const details = [
    settings.address && `${settings.address}, ${settings.city}`,
    settings.openingHours,
    settings.phone,
  ].filter(Boolean);
  const { design } = content;
  return (
    <section
      id="visit"
      className={cn(
        "scroll-mt-12 px-5 text-center",
        surface(design, "bg-mist text-graphite"),
        spacing(design, "py-20 md:py-24"),
      )}
    >
      <h2 className="reveal text-[calc(clamp(32px,5vw,56px)*var(--hs,1))] font-bold tracking-[-0.04em]">
        {content.title}
      </h2>
      <p className="text-fog mt-3.5 text-[17px] leading-relaxed md:text-[21px]">
        {details.join(" · ")}
      </p>
      <div className="mt-5 flex flex-col justify-center gap-1 text-[17px] sm:flex-row sm:gap-7">
        {settings.mapUrl && (
          <a href={settings.mapUrl} className="text-accent-strong p-2 hover:underline">
            Get directions <span aria-hidden>›</span>
          </a>
        )}
        {settings.telegramUsername && (
          <a
            href={`https://t.me/${settings.telegramUsername}`}
            className="text-accent-strong p-2 hover:underline"
          >
            Message us on Telegram <span aria-hidden>›</span>
          </a>
        )}
        {settings.phone && (
          <a
            href={`tel:${settings.phone.replace(/\s/g, "")}`}
            className="text-accent-strong p-2 hover:underline"
          >
            Call us <span aria-hidden>›</span>
          </a>
        )}
      </div>
    </section>
  );
}
