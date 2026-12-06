import Link from "next/link";
import type { SectionContentMap } from "@/api/types";
import { formatEtb } from "@/lib/money";
import type { CatalogProduct } from "@/api/types";
import { BagArt } from "../bag-art";
import { ProductCarousel } from "../product-carousel";

const ROAST = { light: "Light", medium: "Medium", dark: "Dark" } as const;

export function ProductTilesSection({
  content,
  products,
}: {
  content: SectionContentMap["product_tiles"];
  products: CatalogProduct[];
}) {
  const shown = content.productSlugs.length
    ? content.productSlugs
        .map((s) => products.find((p) => p.slug === s))
        .filter((p): p is CatalogProduct => !!p)
    : products;
  if (shown.length === 0) return null;

  if (content.layout === "carousel") {
    return (
      <section
        id="beans"
        aria-label={content.title || "Our coffees"}
        className="bg-mist text-graphite scroll-mt-12 py-16 md:py-24"
      >
        {content.title && (
          <h2 className="container-lens mb-8 text-[calc(clamp(32px,4.6vw,56px)*var(--hs,1))] leading-[1.05] font-bold tracking-[-0.04em] md:mb-10">
            {content.title}
          </h2>
        )}
        <ProductCarousel label={content.title || "Our coffees"}>
          {shown.map((p, i) => (
            <li key={p.id} className="flex w-[min(82vw,400px)] shrink-0 snap-start">
              <Tile
                product={p}
                index={i}
                className="min-h-[500px] w-full rounded-[28px] md:min-h-[560px]"
              />
            </li>
          ))}
        </ProductCarousel>
      </section>
    );
  }

  return (
    <section
      id="beans"
      aria-label={content.title || "Our coffees"}
      className="bg-mist text-graphite scroll-mt-12 p-2.5 md:p-3"
    >
      {content.title && <h2 className="sr-only">{content.title}</h2>}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(420px,100%),1fr))] gap-2.5 md:gap-3">
        {shown.map((p, i) => (
          <Tile key={p.id} product={p} index={i} className="min-h-[460px] md:min-h-[560px]" />
        ))}
      </div>
    </section>
  );
}

/** One coffee: roast and region, name, tagline, Buy link with price, and the bag picture. */
function Tile({
  product: p,
  index: i,
  className,
}: {
  product: CatalogProduct;
  index: number;
  className: string;
}) {
  const dark = i % 4 === 1 || i % 4 === 2;
  return (
    <article
      className={`flex flex-col items-center overflow-hidden px-6 pt-10 text-center md:pt-14 ${className} ${dark ? (i % 4 === 1 ? "bg-ink text-mist" : "bg-graphite text-mist") : "bg-paper text-graphite"}`}
    >
      <p className="text-xs font-semibold tracking-[0.04em] uppercase opacity-70 md:text-sm">
        {ROAST[p.roast]} roast · {p.region.split(",")[0]}
      </p>
      <h3 className="mt-1.5 text-4xl font-bold tracking-[-0.035em] md:text-5xl">{p.name}</h3>
      {p.tagline && <p className="mt-1.5 text-[17px] opacity-75 md:text-[21px]">{p.tagline}</p>}
      <div className="mt-4 flex gap-6 text-[17px]">
        <Link
          href={`/beans/${p.slug}`}
          className={dark ? "text-accent hover:underline" : "text-accent-strong hover:underline"}
        >
          Buy <span aria-hidden>›</span>
        </Link>
        {p.fromPriceCents !== null && (
          <span className="opacity-75">From {formatEtb(p.fromPriceCents)}</span>
        )}
      </div>
      <Link
        href={`/beans/${p.slug}`}
        className="mt-auto block w-[200px] pt-7 md:w-[240px]"
        tabIndex={-1}
        aria-hidden
      >
        <BagArt
          imageUrl={p.imageUrl}
          bagColor={p.bagColor}
          name={p.name}
          className="[container-type:inline-size] aspect-[6/7] w-full"
          sizes="240px"
        />
      </Link>
    </article>
  );
}
