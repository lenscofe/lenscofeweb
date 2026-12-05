import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getCatalog, getShopSettings } from "@/api/server";
import { Checkout } from "@/components/site/checkout";

export const metadata: Metadata = { title: "Your bag", robots: { index: false } };

export default function BagPage() {
  return (
    <div className="container-lens min-h-[70vh]">
      <Suspense fallback={<p className="text-ash py-24 text-center">Loading your bag…</p>}>
        <BagCheckout />
      </Suspense>
    </div>
  );
}

async function BagCheckout() {
  await connection();
  const [s, catalog] = await Promise.all([getShopSettings(), getCatalog()]);
  // Current photos by coffee, so bags filled before a photo was added or changed still show it.
  const photos = Object.fromEntries(
    catalog.flatMap((p) => (p.imageUrl ? [[p.slug, p.imageUrl] as const] : [])),
  );
  return (
    <Checkout
      deliveryFeeCents={s.deliveryFeeCents}
      freeDeliveryThresholdCents={s.freeDeliveryThresholdCents}
      pickupText={s.pickupReadyText}
      acceptingOrders={s.acceptingOrders}
      photos={photos}
    />
  );
}
