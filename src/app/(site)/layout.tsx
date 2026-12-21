import { connection } from "next/server";
import { Suspense } from "react";
import { getCatalog, getPages, getShopSettings } from "@/api/server";
import { AppLoader } from "@/components/site/story/app-loader";
import { ART_FLAG, ART_VERSION } from "@/components/site/story/art-cache";
import { bagInfoFor, storyCoffee } from "@/components/site/story/coffee-data";
import { LoadingScreen } from "@/components/site/story/story-loader";
import { SiteFooter } from "@/components/site/footer";
import { SiteHeader } from "@/components/site/header";
import { publicEnv } from "@/env";
import { pageNavItems, telegramHref } from "@/lib/site";

/**
 * Pages render at request time from cached API data (see src/api/server.ts), so the build never
 * needs the API. Each data-dependent part streams inside its own Suspense boundary.
 */
/**
 * Runs before anything is drawn: a visitor whose browser keeps this build's 3D pictures (see
 * art-cache.ts) is marked returning, and the loading screen never shows for them.
 */
const RETURNING = `try{if(localStorage.getItem(${JSON.stringify(ART_FLAG)})===${JSON.stringify(ART_VERSION)})document.documentElement.setAttribute("data-returning","")}catch(e){}`;

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: RETURNING }} />
      <a
        href="#main"
        className="focus:bg-mist focus:text-ink sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <Suspense
        fallback={
          <SiteHeader
            announcement={null}
            telegram={telegramHref({ telegramUsername: "" }, publicEnv.telegramBotUsername)}
          />
        }
      >
        <Header />
      </Suspense>
      <main id="main">{children}</main>
      <Suspense>
        <Footer />
      </Suspense>
      {/* The visit's loading screen: up from the first paint, then it loads every coffee's 3D
          once (see app-loader.tsx). */}
      <Suspense fallback={<LoadingScreen progress={0} leaving={false} />}>
        <Preload />
      </Suspense>
    </>
  );
}

async function Header() {
  await connection();
  const [settings, pages] = await Promise.all([getShopSettings(), getPages()]);
  const { announcement } = settings;
  return (
    <SiteHeader
      announcement={announcement.enabled && announcement.text ? announcement.text : null}
      telegram={telegramHref(settings, publicEnv.telegramBotUsername)}
      pages={pageNavItems(pages)}
    />
  );
}

async function Footer() {
  await connection();
  const [settings, pages] = await Promise.all([getShopSettings(), getPages()]);
  return <SiteFooter settings={settings} pages={pages} />;
}

async function Preload() {
  await connection();
  const products = await getCatalog();
  return <AppLoader bags={products.map((p) => bagInfoFor(storyCoffee(p)))} />;
}
