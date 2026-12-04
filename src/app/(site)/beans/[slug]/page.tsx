import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getProductBySlug } from "@/api/server";
import { BagArt } from "@/components/site/bag-art";
import { BuyPanel } from "@/components/site/buy-panel";

const ROAST = { light: "Light roast", medium: "Medium roast", dark: "Dark roast" } as const;

export async function generateMetadata({ params }: PageProps<"/beans/[slug]">): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return { title: "Coffee not found" };
  return {
    title: `${product.name} — ${ROAST[product.roast]}`,
    description: `${product.tagline} ${product.description}`.trim(),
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
  const product = await getProductBySlug(slug);
  if (!product) notFound();

  const facts = [
    ["Region", product.region],
    ["Process", product.process],
    ["Altitude", product.altitude],
    ["Variety", product.variety],
  ].filter((f): f is [string, string] => Boolean(f[1]));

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
          <BuyPanel product={product} />
        </div>
      </section>

      <section className="border-t border-[#1F1F1F]">
        <div className="container-lens flex flex-wrap gap-14 py-20 md:py-24">
          <div className="min-w-0 flex-[1_1_340px]">
            <p className="text-fog text-xs tracking-[0.2em]">01 — ORIGIN</p>
            <h2 className="mt-4 text-[clamp(36px,5vw,52px)] leading-none font-bold tracking-[-0.04em]">
              Grown at the edge of the{" "}
              <span className="font-serif font-normal italic">clouds.</span>
            </h2>
            {product.description && (
              <p className="text-ash mt-5 max-w-[440px] text-[17px] leading-relaxed">
                {product.description}
              </p>
            )}
          </div>
          <dl className="border-charcoal grid min-w-0 flex-[1_1_440px] grid-cols-2 border-t">
            {facts.map(([k, v]) => (
              <div key={k} className="border-charcoal border-b py-5">
                <dt className="text-fog text-xs tracking-[0.12em] uppercase">{k}</dt>
                <dd className="mt-1.5 text-[22px] font-semibold tracking-[-0.02em]">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="border-t border-[#1F1F1F]">
        <div className="container-lens py-20 md:py-24">
          <p className="text-fog text-xs tracking-[0.2em]">02 — BREW GUIDE</p>
          <ol className="mt-10 grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
            {[
              ["i.", "15 g", "Whole beans, ground just before brewing"],
              ["ii.", "250 ml", "Water at 93 °C"],
              ["iii.", "0:45", "Bloom with 40 ml, then pour slowly"],
              ["iv.", "3:00", "Total brew time"],
            ].map(([n, v, k]) => (
              <li key={n} className="rounded-[22px] border border-[#1F1F1F] bg-[#141414] p-7">
                <p className="text-accent font-serif text-[40px] italic">{n}</p>
                <p className="mt-3.5 text-[28px] font-bold tracking-[-0.03em]">{v}</p>
                <p className="text-ash mt-1.5 text-sm">{k}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
}
