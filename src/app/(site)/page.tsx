import { connection } from "next/server";
import { Suspense } from "react";
import { getCatalog, getHomeSections, getShopSettings } from "@/api/server";
import { SectionRenderer } from "@/components/site/section-renderer";
import { publicEnv } from "@/env";

export default function HomePage() {
  return (
    <Suspense fallback={<div className="bg-ink min-h-[90vh] animate-pulse" aria-busy />}>
      <Home />
    </Suspense>
  );
}

async function Home() {
  await connection();
  const [sections, products, settings] = await Promise.all([
    getHomeSections(),
    getCatalog(),
    getShopSettings(),
  ]);

  return (
    <>
      {sections.map((section) => (
        <SectionRenderer
          key={section.id}
          section={section}
          products={products}
          settings={settings}
          botUsername={publicEnv.telegramBotUsername}
        />
      ))}
      <script
        type="application/ld+json"
        // Structured data so search engines show LENS as a local coffee roaster.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "CafeOrCoffeeShop",
            name: settings.shopName,
            address: settings.address ? `${settings.address}, ${settings.city}` : settings.city,
            telephone: settings.phone || undefined,
            openingHours: settings.openingHours,
            url: publicEnv.siteUrl,
          }).replace(/</g, "\\u003c"),
        }}
      />
    </>
  );
}
