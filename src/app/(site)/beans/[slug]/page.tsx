import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getCatalog, getProductBySlug } from "@/api/server";
import { storyCoffee } from "@/components/site/story/coffee-data";
import { CoffeeDetail } from "@/components/site/story/coffee-detail";
import { StickyBuyBar } from "@/components/site/sticky-buy-bar";
import { publicEnv } from "@/env";
import { formatEtb } from "@/lib/money";
import {
  DEFAULT_GUIDE,
  flavourScales,
  pickRelated,
  priceRange,
  productJsonLd,
  splitLastWord,
  toJsonLd,
} from "@/lib/product";

const ROAST = { light: "Light roast", medium: "Medium roast", dark: "Dark roast" } as const;
const BUY_PANEL_ID = "buy";

/** Coffees that were renamed: the old address leads to the new one (unless it is in use again). */
const RENAMED = new Map([["espresso", "nekemte"]]);

export async function generateMetadata({ params }: PageProps<"/beans/[slug]">): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const product =
    (await getProductBySlug(slug)) ?? (await getProductBySlug(RENAMED.get(slug) ?? slug));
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
  if (!product) {
    const renamed = RENAMED.get(slug);
    if (renamed && catalog.some((p) => p.slug === renamed)) redirect(`/beans/${renamed}`);
    notFound();
  }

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

  const guide = details.brewGuide.filter((s) => s.value.trim() || s.label.trim());

  return (
    <>
      <CoffeeDetail
        coffee={storyCoffee(product)}
        facts={facts}
        storyHead={storyHead}
        storyLast={storyLast}
        description={product.description}
        scales={scales}
        methods={methods}
        guide={guide.length ? guide : DEFAULT_GUIDE}
        gallery={gallery}
        related={related.map(storyCoffee)}
        buyPanelId={BUY_PANEL_ID}
      />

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
    </>
  );
}
