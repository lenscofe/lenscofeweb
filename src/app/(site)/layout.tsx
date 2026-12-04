import { connection } from "next/server";
import { Suspense } from "react";
import { getPages, getShopSettings } from "@/api/server";
import { SiteFooter } from "@/components/site/footer";
import { SiteHeader } from "@/components/site/header";
import { pageNavItems } from "@/lib/site";

/**
 * Pages render at request time from cached API data (see src/api/server.ts), so the build never
 * needs the API. Each data-dependent part streams inside its own Suspense boundary.
 */
export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a
        href="#main"
        className="focus:bg-mist focus:text-ink sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <Suspense fallback={<SiteHeader announcement={null} />}>
        <Header />
      </Suspense>
      <main id="main">{children}</main>
      <Suspense>
        <Footer />
      </Suspense>
    </>
  );
}

async function Header() {
  await connection();
  const [{ announcement }, pages] = await Promise.all([getShopSettings(), getPages()]);
  return (
    <SiteHeader
      announcement={announcement.enabled && announcement.text ? announcement.text : null}
      pages={pageNavItems(pages)}
    />
  );
}

async function Footer() {
  await connection();
  const [settings, pages] = await Promise.all([getShopSettings(), getPages()]);
  return <SiteFooter settings={settings} pages={pages} />;
}
