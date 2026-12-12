import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getCatalog } from "@/api/server";
import { BeansLineup } from "@/components/site/story/beans-lineup";
import { storyCoffee } from "@/components/site/story/coffee-data";

export const metadata: Metadata = {
  title: "Our coffees",
  description: "Every LENS coffee, roasted in Addis Ababa. Choose one to see where it grows.",
  alternates: { canonical: "/beans" },
};

export default function BeansPage() {
  return (
    <Suspense fallback={<div className="min-h-svh bg-[#f5f5f7]" aria-busy />}>
      <Beans />
    </Suspense>
  );
}

async function Beans() {
  await connection();
  const products = await getCatalog();
  return <BeansLineup coffees={products.map(storyCoffee)} />;
}
