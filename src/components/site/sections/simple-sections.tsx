import Image from "next/image";
import { ButtonLink } from "@/components/ui/button";
import type { SectionContentMap } from "@/api/types";
import type { ShopSettings } from "@/api/types";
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
  return (
    <section className={cn("px-5 py-20 md:py-28", BANNER_TONES[content.tone])}>
      <div className="reveal mx-auto flex max-w-[1100px] flex-wrap items-center gap-12">
        <div className="min-w-0 flex-[1_1_420px]">
          {content.eyebrow && (
            <p className={cn("eyebrow", gold ? "text-gold" : "opacity-70")}>{content.eyebrow}</p>
          )}
          <h2
            className={cn(
              "mt-3 text-[clamp(40px,6vw,72px)] leading-[0.98] tracking-[-0.03em]",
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
              variant={content.tone === "accent" ? "dark" : "accent"}
            >
              {content.buttonLabel}
            </ButtonLink>
          )}
        </div>
        {imageUrl && (
          <div className="relative aspect-[4/5] min-w-0 flex-[1_1_360px] overflow-hidden rounded-3xl">
            <Image
              src={imageUrl}
              alt=""
              fill
              sizes="(min-width: 768px) 500px, 90vw"
              className="object-cover"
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
  return (
    <section className="bg-ink">
      <div
        className={cn(
          "container-lens reveal flex flex-wrap items-center gap-14 py-20 md:py-28",
          content.imageSide === "right" && "flex-row-reverse",
        )}
      >
        <div className="relative aspect-[4/3] min-w-0 flex-[1_1_420px] overflow-hidden rounded-3xl bg-[#3F5A3A]">
          {imageUrl && (
            <Image
              src={imageUrl}
              alt=""
              fill
              sizes="(min-width: 768px) 600px, 90vw"
              className="object-cover"
            />
          )}
        </div>
        <div className="min-w-0 flex-[1_1_420px]">
          {content.eyebrow && <p className="eyebrow text-ash">{content.eyebrow}</p>}
          <h2 className="mt-4 text-[clamp(36px,5vw,52px)] leading-none font-bold tracking-[-0.04em]">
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

export function GallerySection({
  content,
  images,
}: {
  content: SectionContentMap["gallery"];
  images: { url: string; alt: string }[];
}) {
  if (images.length === 0) return null;
  return (
    <section className="bg-ink py-20">
      <div className="container-lens reveal">
        {content.title && (
          <h2 className="mb-10 text-center text-[clamp(32px,5vw,52px)] font-bold tracking-[-0.04em]">
            {content.title}
          </h2>
        )}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {images.map((img, i) => (
            <div key={i} className="bg-graphite relative aspect-square overflow-hidden rounded-2xl">
              <Image
                src={img.url}
                alt={img.alt}
                fill
                sizes="(min-width: 768px) 33vw, 50vw"
                className="object-cover"
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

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
  return (
    <section
      id="telegram"
      className="bg-graphite flex scroll-mt-12 flex-col items-center overflow-hidden px-5 pt-16 text-center md:pt-20"
    >
      <p className="text-accent text-[15px] font-semibold md:text-[17px]">{content.eyebrow}</p>
      <h2 className="mt-2 text-[clamp(36px,5vw,48px)] font-bold tracking-[-0.035em]">
        {content.title}
      </h2>
      {content.text && <p className="text-ash mt-3 text-[17px] md:text-[19px]">{content.text}</p>}
      <a href={href} className="text-accent mt-5 text-[17px] hover:underline">
        {content.buttonLabel} <span aria-hidden>›</span>
      </a>
      <div className="border-smoke bg-ink relative mt-10 h-[260px] w-[220px] overflow-hidden rounded-t-[40px] border-8 border-b-0 md:h-[300px] md:w-[240px]">
        {imageUrl && <Image src={imageUrl} alt="" fill sizes="240px" className="object-cover" />}
      </div>
    </section>
  );
}

export function FaqSection({ content }: { content: SectionContentMap["faq"] }) {
  if (content.items.length === 0) return null;
  return (
    <section className="bg-mist text-graphite px-5 py-20">
      <div className="reveal mx-auto max-w-[760px]">
        {content.title && (
          <h2 className="mb-8 text-[clamp(32px,5vw,48px)] font-bold tracking-[-0.04em]">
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
  return (
    <section
      id="visit"
      className="bg-mist text-graphite scroll-mt-12 px-5 py-20 text-center md:py-24"
    >
      <h2 className="reveal text-[clamp(32px,5vw,56px)] font-bold tracking-[-0.04em]">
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
