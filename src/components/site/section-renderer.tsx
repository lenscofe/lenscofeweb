import type { ShopSettings } from "@/api/types";
import type { CatalogProduct } from "@/api/types";
import type { LiveSection } from "@/api/types";
import { BusinessSection } from "./sections/business";
import { FeaturesSection } from "./sections/features";
import { HeroSection } from "./sections/hero";
import { Origin3dSection } from "./sections/origin-3d";
import { ProductTilesSection } from "./sections/product-tiles";
import { RoastCompareSection } from "./sections/roast-compare";
import {
  BannerSection,
  FaqSection,
  GallerySection,
  TelegramSection,
  TextImageSection,
  VisitSection,
} from "./sections/simple-sections";
import { SectionShell } from "./section-shell";
import { StatsSection } from "./sections/stats";
import { TestimonialsSection } from "./sections/testimonials";

/**
 * Renders one published section inside its SectionShell (the shared design controls).
 * Image fields arrive as absolute URLs. Adding a section type = schema + component + one case.
 */
export function SectionRenderer(props: {
  section: LiveSection;
  products: CatalogProduct[];
  settings: ShopSettings;
  botUsername: string | undefined;
}) {
  return (
    <SectionShell section={props.section}>
      <SectionBody {...props} />
    </SectionShell>
  );
}

/** Maps each published section to its component. */
function SectionBody({
  section,
  products,
  settings,
  botUsername,
}: {
  section: LiveSection;
  products: CatalogProduct[];
  settings: ShopSettings;
  botUsername: string | undefined;
}) {
  switch (section.type) {
    case "hero":
      return <HeroSection content={section.content} imageUrl={section.content.image} />;
    case "product_tiles":
      return <ProductTilesSection content={section.content} products={products} />;
    case "roast_compare":
      return <RoastCompareSection content={section.content} />;
    case "banner":
      return <BannerSection content={section.content} imageUrl={section.content.image} />;
    case "text_image":
      return <TextImageSection content={section.content} imageUrl={section.content.image} />;
    case "gallery":
      return (
        <GallerySection
          content={section.content}
          images={section.content.images
            .filter((i) => i.image)
            .map((i) => ({ url: i.image, alt: i.alt, focusX: i.focusX, focusY: i.focusY }))}
        />
      );
    case "business":
      return (
        <BusinessSection content={section.content} coffeeNames={products.map((p) => p.name)} />
      );
    case "telegram":
      return (
        <TelegramSection
          content={section.content}
          botUsername={botUsername}
          imageUrl={section.content.image}
        />
      );
    case "faq":
      return <FaqSection content={section.content} />;
    case "visit":
      return <VisitSection content={section.content} settings={settings} />;
    case "features":
      return <FeaturesSection content={section.content} />;
    case "testimonials":
      return <TestimonialsSection content={section.content} />;
    case "stats":
      return <StatsSection content={section.content} />;
    case "origin_3d":
      return <Origin3dSection content={section.content} products={products} />;
  }
}
