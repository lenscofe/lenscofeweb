import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getCatalog, getPage, getShopSettings } from "@/api/server";
import { SectionRenderer } from "@/components/site/section-renderer";
import { publicEnv } from "@/env";

/**
 * Custom pages made in the admin (e.g. /story). Static routes (bag, beans, order) win over this
 * one, and the API reserves those slugs, so the two never collide.
 */
export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const result = await getPage(slug);
  if (!result) return { title: "Page not found" };
  const { page } = result;
  return {
    title: page.title,
    description: page.description || undefined,
    alternates: { canonical: `/${page.slug}` },
    openGraph: { title: page.title, description: page.description || undefined },
  };
}

export default function CustomPage({ params }: PageProps<"/[slug]">) {
  return (
    <Suspense fallback={<div className="bg-ink min-h-[90vh] animate-pulse" aria-busy />}>
      <Page params={params} />
    </Suspense>
  );
}

async function Page({ params }: Pick<PageProps<"/[slug]">, "params">) {
  await connection();
  const { slug } = await params;
  const result = await getPage(slug);
  if (!result) notFound();

  // Only fetch the catalogue when a section needs it (product tiles, bulk-order coffee list,
  // the 3D bag).
  const needsCatalog = result.sections.some(
    (s) => s.type === "product_tiles" || s.type === "business" || s.type === "origin_3d",
  );
  const [products, settings] = await Promise.all([
    needsCatalog ? getCatalog() : Promise.resolve([]),
    getShopSettings(),
  ]);

  if (result.sections.length === 0) {
    return (
      <section className="bg-ink px-5 py-28 text-center md:py-36">
        <h1 className="text-[clamp(44px,7vw,80px)] leading-none font-bold tracking-[-0.045em]">
          {result.page.title}
        </h1>
        {result.page.description && (
          <p className="text-ash mx-auto mt-4 max-w-[560px] text-[19px] leading-snug md:text-[21px]">
            {result.page.description}
          </p>
        )}
      </section>
    );
  }

  return (
    <>
      {/* A hero section carries the page's h1; without one, give the page a hidden heading. */}
      {!result.sections.some((s) => s.type === "hero") && (
        <h1 className="sr-only">{result.page.title}</h1>
      )}
      {result.sections.map((section) => (
        <SectionRenderer
          key={section.id}
          section={section}
          products={products}
          settings={settings}
          botUsername={publicEnv.telegramBotUsername}
        />
      ))}
    </>
  );
}
