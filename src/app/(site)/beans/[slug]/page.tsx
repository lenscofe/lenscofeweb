import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getCatalog, getProductBySlug } from "@/api/server";
import { BagArt } from "@/components/site/bag-art";
import { BuyPanel } from "@/components/site/buy-panel";
import {
  BrewGuide,
  BrewMethodChips,
  FlavourMeters,
  ProductGallery,
  RelatedCoffees,
  SectionLabel,
} from "@/components/site/product-sections";
import { StickyBuyBar } from "@/components/site/sticky-buy-bar";
import { publicEnv } from "@/env";
import { formatEtb } from "@/lib/money";
import {
  flavourScales,
  pickRelated,
  priceRange,
  productJsonLd,
  splitLastWord,
  toJsonLd,
} from "@/lib/product";

const ROAST = { light: "Light roast", medium: "Medium roast", dark: "Dark roast" } as const;
const BUY_PANEL_ID = "buy";

export async function generateMetadata({ params }: PageProps<"/beans/[slug]">): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return { title: "Coffee not found" };
  return {
    title: `${product.name} — ${ROAST[product.roast]}`,
    description: `${product.tagline} ${product.description}`.trim(),
    alternates: { canonical: `/beans/${product.slug}` },
    openGraph: product.imageUrl ? { images: [product.imageUrl] } : undefined,
  };
}

export default function ProductPage({ params }: PageProps<"/beans/[slug]">) {
  return (
    <Suspense fallback={<div className="min-h-[90vh] animate-pulse bg-[#0A0A0A]" aria-busy />}>
      <Product params={params} />
    </Suspense>
  );
}

async function Product({ params }: Pick<PageProps<"/beans/[slug]">, "params">) {
  await connection();
  const { slug } = await params;
  const [product, catalog] = await Promise.all([getProductBySlug(slug), getCatalog()]);
  if (!product) notFound();

  const { details } = product;
  const facts = [
    ["Region", product.region],
    ["Process", product.process],
    ["Altitude", product.altitude],
    ["Variety", product.variety],
    ["Producer", details.producer],
    ["Harvest", details.harvest],
  ].filter((f): f is [string, string] => Boolean(f[1]?.trim()));

  const scales = flavourScales(details);
  const methods = details.brewMethods.filter((m) => m.trim());
  const gallery = details.gallery.filter((g) => g.image);
  const related = pickRelated(catalog, product);
  const range = priceRange(product.variants);
  const fromPrice = product.fromPriceCents ?? range?.low ?? null;
  const [storyHead, storyLast] = details.storyTitle.trim()
    ? splitLastWord(details.storyTitle)
    : ["Grown at the edge of the ", "clouds."];

  // Sections are numbered in the order they appear; optional ones drop out of the count.
  const hasFlavour = scales.length > 0 || methods.length > 0;
  const numbered = ["Origin", hasFlavour && "Flavour", "Brew guide", gallery.length && "Gallery"];
  const number = (name: string) => numbered.filter(Boolean).indexOf(name) + 1;

  return (
    <div className="bg-[#0A0A0A]">
      <div className="border-b border-white/8">
        <div className="container-lens text-ash flex min-h-12 items-center text-xs">
          <Link href="/#beans" className="hover:text-mist">
            Beans
          </Link>
          <span aria-hidden className="px-2">
            /
          </span>
          <span className="text-mist">{product.name}</span>
        </div>
      </div>

      <section className="container-lens flex flex-wrap gap-14 py-12 md:py-16">
        <div className="min-w-0 flex-[999_1_520px]">
          <div className="flex aspect-square items-end justify-center overflow-hidden rounded-[28px] bg-[radial-gradient(60%_55%_at_50%_70%,#5A2A14,#121212_75%)]">
            <BagArt
              imageUrl={product.imageUrl}
              bagColor={product.bagColor}
              name={product.name}
              priority
              sizes="(min-width: 768px) 600px, 90vw"
              className={
                product.imageUrl
                  ? "size-full"
                  : "[container-type:inline-size] aspect-[0.68] w-[46%] shadow-[0_50px_80px_rgba(0,0,0,0.6)]"
              }
            />
          </div>
        </div>

        <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-7">
          <div>
            <p className="eyebrow text-accent">
              {ROAST[product.roast]}
              {product.process ? ` · ${product.process}` : ""}
            </p>
            <h1 className="mt-3 text-[clamp(48px,6vw,64px)] leading-[0.95] font-bold tracking-[-0.045em]">
              {product.name}
              <span className="text-accent font-serif font-normal italic">.</span>
            </h1>
            {product.tastingNotes.length > 0 && (
              <p className="text-silver mt-3.5 font-serif text-[28px] leading-tight italic">
                {product.tastingNotes.join(", ")}.
              </p>
            )}
          </div>
          <div
            id={BUY_PANEL_ID}
            tabIndex={-1}
            aria-label="Buy"
            role="region"
            className="scroll-mt-20 focus:outline-none"
          >
            <BuyPanel product={product} />
          </div>
        </div>
      </section>

      <section className="border-t border-[#1F1F1F]">
        <div className="container-lens flex flex-wrap gap-14 py-20 md:py-24">
          <div className="reveal min-w-0 flex-[1_1_340px]">
            <SectionLabel index={number("Origin")}>Origin</SectionLabel>
            <h2 className="mt-4 text-[clamp(36px,5vw,52px)] leading-none font-bold tracking-[-0.04em]">
              {storyHead}
              <span className="font-serif font-normal italic">{storyLast}</span>
            </h2>
            {product.description && (
              <p className="text-ash mt-5 max-w-[440px] text-[17px] leading-relaxed">
                {product.description}
              </p>
            )}
          </div>
          {facts.length > 0 && (
            <dl className="border-charcoal reveal grid min-w-0 flex-[1_1_440px] grid-cols-2 content-start border-t">
              {facts.map(([k, v]) => (
                <div key={k} className="border-charcoal border-b py-5 pr-4">
                  <dt className="text-fog text-xs tracking-[0.12em] uppercase">{k}</dt>
                  <dd className="mt-1.5 text-[22px] font-semibold tracking-[-0.02em]">{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </section>

      {hasFlavour && (
        <section className="border-t border-[#1F1F1F]">
          <div className="container-lens flex flex-wrap gap-14 py-20 md:py-24">
            <div className="reveal min-w-0 flex-[1_1_340px]">
              <SectionLabel index={number("Flavour")}>Flavour</SectionLabel>
              <h2 className="mt-4 text-[clamp(36px,5vw,52px)] leading-none font-bold tracking-[-0.04em]">
                In the <span className="font-serif font-normal italic">cup.</span>
              </h2>
              {methods.length > 0 && (
                <div className="mt-8">
                  <p className="text-ash mb-3 text-[13px]">Brews well with</p>
                  <BrewMethodChips methods={methods} />
                </div>
              )}
            </div>
            {scales.length > 0 && (
              <div className="reveal min-w-0 flex-[1_1_440px]">
                <FlavourMeters scales={scales} />
              </div>
            )}
          </div>
        </section>
      )}

      <section className="border-t border-[#1F1F1F]">
        <div className="container-lens py-20 md:py-24">
          <SectionLabel index={number("Brew guide")}>Brew guide</SectionLabel>
          <BrewGuide steps={details.brewGuide.filter((s) => s.value.trim() || s.label.trim())} />
        </div>
      </section>

      {gallery.length > 0 && (
        <section className="border-t border-[#1F1F1F]">
          <div className="container-lens py-20 md:py-24">
            <SectionLabel index={number("Gallery")}>Gallery</SectionLabel>
            <ProductGallery images={gallery} name={product.name} />
          </div>
        </section>
      )}

      {related.length > 0 && (
        <section className="border-t border-[#1F1F1F]">
          <div className="container-lens py-20 md:py-24">
            <h2 className="reveal text-[clamp(32px,4.5vw,48px)] leading-none font-bold tracking-[-0.04em]">
              You might also <span className="font-serif font-normal italic">like.</span>
            </h2>
            <RelatedCoffees products={related} />
          </div>
        </section>
      )}

      {product.variants.length > 0 && (
        <StickyBuyBar
          targetId={BUY_PANEL_ID}
          name={product.name}
          price={fromPrice !== null ? `From ${formatEtb(fromPrice)}` : null}
        />
      )}

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: toJsonLd(productJsonLd(product, `${publicEnv.siteUrl}/beans/${product.slug}`)),
        }}
      />
    </div>
  );
}
