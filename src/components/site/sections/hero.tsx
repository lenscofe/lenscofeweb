import Image from "next/image";
import { Wordmark } from "@/components/brand/glyph";
import { ButtonLink } from "@/components/ui/button";
import type { SectionContentMap } from "@/api/types";

export function HeroSection({
  content,
  imageUrl,
}: {
  content: SectionContentMap["hero"];
  imageUrl: string | null;
}) {
  return (
    <section className="overflow-hidden bg-[radial-gradient(60%_50%_at_50%_78%,#4A2414_0%,#000_70%)] px-5 pt-14 text-center md:pt-24">
      {content.eyebrow && (
        <p className="text-accent mb-2 text-[17px] font-semibold md:text-[21px]">
          {content.eyebrow}
        </p>
      )}
      <h1 className="text-[clamp(52px,9vw,96px)] leading-none font-bold tracking-[-0.045em]">
        {content.title}
      </h1>
      {content.subtitle && (
        <p className="text-ash mx-auto mt-3.5 max-w-[640px] text-[21px] leading-tight font-medium md:text-[28px]">
          {content.subtitle}
        </p>
      )}
      <div className="mt-7 flex flex-wrap justify-center gap-3.5">
        {content.primaryLabel && (
          <ButtonLink href={content.primaryHref || "#beans"}>{content.primaryLabel}</ButtonLink>
        )}
        {content.secondaryLabel && (
          <ButtonLink href={content.secondaryHref || "#beans"} variant="outline">
            {content.secondaryLabel}
          </ButtonLink>
        )}
      </div>
      <div className="relative mx-auto mt-12 aspect-[3/4] w-[min(420px,80%)] overflow-hidden rounded-t-[28px] border border-b-0 border-white/8 bg-[linear-gradient(180deg,#2A1A12,#120B07)] md:mt-16">
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt={content.title}
            fill
            priority
            sizes="(min-width: 768px) 420px, 80vw"
            className="object-cover"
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
