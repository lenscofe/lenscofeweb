import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getPublicOrder } from "@/api/server";
import { OrderStatusView } from "@/components/site/order-status";

/** Same alphabet as the API's order codes (no 0/O, 1/I/L). */
const ORDER_CODE_PATTERN = /^LN-[2-9A-HJKMNP-Z]{5}$/;

export const metadata: Metadata = { title: "Your order", robots: { index: false } };

export default function OrderPage({ params, searchParams }: PageProps<"/order/[code]">) {
  return (
    <div className="container-lens min-h-[70vh] bg-[radial-gradient(70%_40%_at_50%_10%,#4A2414,#000_70%)] py-16 md:py-24">
      <Suspense fallback={<p className="text-ash text-center">Loading your order…</p>}>
        <OrderLoader params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function OrderLoader({
  params,
  searchParams,
}: Pick<PageProps<"/order/[code]">, "params" | "searchParams">) {
  await connection();
  const [{ code }, query] = await Promise.all([params, searchParams]);
  const normalized = code.toUpperCase();
  if (!ORDER_CODE_PATTERN.test(normalized)) notFound();
  const order = await getPublicOrder(normalized);
  if (!order) notFound();
  return <OrderStatusView order={order} justPlaced={query.new === "1"} />;
}
