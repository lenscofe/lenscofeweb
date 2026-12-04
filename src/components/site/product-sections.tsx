import Image from "next/image";
import Link from "next/link";
import type { CatalogProduct, ProductDetails } from "@/api/types";
import { formatEtb } from "@/lib/money";
import { roman, type FlavourScale } from "@/lib/product";
import { cn } from "@/lib/utils";
import { BagArt } from "./bag-art";

const ROAST = { light: "Light", medium: "Medium", dark: "Dark" } as const;

/** Section number label, e.g. "02 — FLAVOUR". */
export function SectionLabel({ index, children }: { index: number; children: string }) {
  return (
    <p className="text-fog text-xs tracking-[0.2em]">
      {String(index).padStart(2, "0")} — {children.toUpperCase()}
    </p>
  );
}

export function FlavourMeters({ scales }: { scales: FlavourScale[] }) {
  return (
    <ul className="border-charcoal border-t">
      {scales.map((s) => (
        <li key={s.key} className="border-charcoal border-b py-5">
          <div className="flex items-baseline justify-between">
            <span id={`scale-${s.key}`} className="text-[17px] font-semibold tracking-[-0.01em]">
              {s.label}
            </span>
            <span aria-hidden className="text-fog text-[13px] tabular-nums">
              {s.value} / 5
            </span>
          </div>
          <div
            role="meter"
            aria-labelledby={`scale-${s.key}`}
            aria-valuemin={0}
            aria-valuemax={5}
            aria-valuenow={s.value}
            aria-valuetext={`${s.value} of 5`}
            className="mt-3 grid grid-cols-5 gap-1.5"
          >
            {[1, 2, 3, 4, 5].map((step) => (
              <span
                key={step}
                className={cn("h-1.5 rounded-full", step <= s.value ? "bg-accent" : "bg-charcoal")}
              />
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function BrewMethodChips({ methods }: { methods: string[] }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Brew methods">
      {methods.map((m) => (
        <li
          key={m}
          className="border-smoke text-silver rounded-full border px-4 py-2 text-[15px] leading-none"
        >
          {m}
        </li>
      ))}
    </ul>
  );
}

/** The standard LENS recipe, used when a coffee has no brew guide of its own. */
const DEFAULT_GUIDE = [
  { value: "15 g", label: "Whole beans, ground just before brewing" },
  { value: "250 ml", label: "Water at 93 °C" },
  { value: "0:45", label: "Bloom with 40 ml, then pour slowly" },
  { value: "3:00", label: "Total brew time" },
];

export function BrewGuide({ steps }: { steps: ProductDetails["brewGuide"] }) {
  const shown = steps.length ? steps : DEFAULT_GUIDE;
  return (
    <ol className="mt-10 grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
      {shown.map((step, i) => (
        <li
          key={i}
          className="reveal rounded-[22px] border border-[#1F1F1F] bg-[#141414] p-7 md:max-w-[420px]"
        >
          <p aria-hidden className="text-accent font-serif text-[40px] italic">
            {roman(i + 1)}.
          </p>
          <p className="mt-3.5 text-[28px] font-bold tracking-[-0.03em]">{step.value}</p>
          <p className="text-ash mt-1.5 text-sm">{step.label}</p>
        </li>
      ))}
    </ol>
  );
}

export function ProductGallery({
  images,
  name,
}: {
  images: ProductDetails["gallery"];
  name: string;
}) {
  const many = images.length >= 3;
  return (
    <ul
      className={cn(
        "mt-10 grid gap-3",
        images.length === 1 ? "grid-cols-1" : "grid-cols-2",
        many && "md:grid-cols-3",
      )}
    >
      {images.map((img, i) => {
        const lead = many && i === 0;
        return (
          <li
            key={img.image}
            className={cn(
              "reveal bg-graphite relative overflow-hidden rounded-[22px]",
              images.length === 1 ? "aspect-[16/10]" : "aspect-square",
              lead && "col-span-2 md:row-span-2",
            )}
          >
            <Image
              src={img.image}
              alt={img.alt || `${name}, photo ${i + 1}`}
              fill
              sizes={
                images.length === 1
                  ? "(min-width: 1240px) 1176px, 100vw"
                  : lead
                    ? "(min-width: 768px) 66vw, 100vw"
                    : "(min-width: 768px) 33vw, 50vw"
              }
              className="object-cover"
            />
          </li>
        );
      })}
    </ul>
  );
}

export function RelatedCoffees({ products }: { products: CatalogProduct[] }) {
  return (
    <ul className="mt-10 grid gap-4 md:grid-cols-3">
      {products.map((p) => (
        <li key={p.id} className="reveal">
          <Link
            href={`/beans/${p.slug}`}
            className="group hover:border-smoke flex h-full flex-col overflow-hidden rounded-[22px] border border-[#1F1F1F] bg-[#141414] transition-colors"
          >
            <div className="flex aspect-[4/3] items-end justify-center overflow-hidden bg-[radial-gradient(60%_60%_at_50%_80%,#5A2A14,#121212_75%)]">
              <BagArt
                imageUrl={p.imageUrl}
                bagColor={p.bagColor}
                name={p.name}
                sizes="(min-width: 768px) 380px, 90vw"
                className={cn(
                  "transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none",
                  p.imageUrl
                    ? "size-full"
                    : "[container-type:inline-size] aspect-[0.68] w-[38%] shadow-[0_30px_50px_rgba(0,0,0,0.5)]",
                )}
              />
            </div>
            <div className="flex flex-1 flex-col p-6">
              <p className="text-fog text-xs font-semibold tracking-[0.12em] uppercase">
                {ROAST[p.roast]} roast · {p.region.split(",")[0]}
              </p>
              <h3 className="mt-2 text-[28px] leading-none font-bold tracking-[-0.035em]">
                {p.name}
              </h3>
              {p.tastingNotes.length > 0 && (
                <p className="text-ash mt-2 font-serif text-[19px] leading-snug italic">
                  {p.tastingNotes.join(", ")}.
                </p>
              )}
              <p className="mt-auto flex items-center justify-between pt-6 text-[15px]">
                <span className="text-silver">
                  {p.fromPriceCents !== null ? `From ${formatEtb(p.fromPriceCents)}` : ""}
                </span>
                <span className="text-accent">
                  View <span aria-hidden>›</span>
                </span>
              </p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
