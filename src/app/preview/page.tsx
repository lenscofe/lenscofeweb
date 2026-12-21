import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getCatalog, getShopSettings } from "@/api/server";
import { SectionPreview } from "@/components/preview/section-preview";

export const metadata: Metadata = { title: "Preview", robots: { index: false, follow: false } };

/**
 * What the admin's section editor shows beside the form: one section, as the website draws it,
 * with the words being typed (see section-preview.tsx). Only the admin may frame this page
 * (next.config.ts), and it reads nothing a visitor couldn't: drafts come from the editor.
 */
export default function PreviewPage() {
  return (
    <main>
      <Suspense>
        <Preview />
      </Suspense>
    </main>
  );
}

async function Preview() {
  await connection();
  const [products, settings] = await Promise.all([getCatalog(), getShopSettings()]);
  return <SectionPreview products={products} settings={settings} />;
}
