import { formatEtb, formatGrams } from "@/lib/money";
import type { PublicOrder } from "@/api/types";
import { STATUS_LABEL, statusFlow, type OrderStatus } from "@/lib/orders/status";

const timeFmt = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  day: "numeric",
  month: "short",
  timeZone: "Africa/Addis_Ababa",
});

/** Progress timeline + receipt for the customer order page. */
export function OrderStatusView({
  order,
  justPlaced,
}: {
  order: PublicOrder;
  justPlaced?: boolean;
}) {
  const cancelled = order.status === "cancelled";
  const flow = statusFlow(order.fulfillment);
  const currentIndex = flow.indexOf(order.status as OrderStatus);
  const reachedAt = new Map<string, Date>();
  for (const e of order.events)
    if (!reachedAt.has(e.toStatus)) reachedAt.set(e.toStatus, new Date(e.createdAt));

  return (
    <div className="mx-auto flex max-w-[520px] flex-col items-center text-center">
      <div
        className={`flex size-22 items-center justify-center rounded-full ${cancelled ? "bg-smoke" : "bg-accent"}`}
      >
        <svg
          width="40"
          height="40"
          viewBox="0 0 24 24"
          fill="none"
          stroke={cancelled ? "#f5f5f7" : "#000"}
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          {cancelled ? <path d="M7 7l10 10M17 7L7 17" /> : <path d="M5 12.5l4.5 4.5L19 7.5" />}
        </svg>
      </div>
      <h1 className="mt-7 text-[34px] font-bold tracking-[-0.035em]">
        {cancelled
          ? "Order cancelled."
          : justPlaced
            ? "Order placed."
            : STATUS_LABEL[order.status] + "."}
      </h1>
      <p className="text-ash mt-2 text-[17px]">
        Order <b className="text-mist font-semibold">{order.code}</b>
        {justPlaced && " · We'll call you to confirm."}
      </p>

      {!cancelled && (
        <ol className="bg-graphite mt-10 w-full rounded-[20px] px-5 py-2 text-left">
          {flow.map((s, i) => {
            const done = i <= currentIndex;
            const at = reachedAt.get(s);
            return (
              <li key={s} className="flex items-center gap-3.5 py-3.5">
                <span
                  aria-hidden
                  className={`size-3 shrink-0 rounded-full ${done ? "bg-accent" : "border-2 border-[#48484A]"}`}
                />
                <span className={`flex-1 text-[17px] ${done ? "" : "text-ash"}`}>
                  {s === "new" ? "Order received" : STATUS_LABEL[s]}
                  <span className="sr-only">{done ? " (done)" : " (pending)"}</span>
                </span>
                {at && <span className="text-fog text-[13px]">{timeFmt.format(at)}</span>}
              </li>
            );
          })}
        </ol>
      )}

      <div className="bg-graphite mt-4 w-full rounded-[20px] p-5 text-left text-[15px]">
        <ul className="flex flex-col gap-1.5">
          {order.items.map((it, i) => (
            <li key={i} className="flex justify-between gap-4">
              <span>
                {it.quantity} × {it.productName}{" "}
                <span className="text-ash">{formatGrams(it.sizeGrams)}</span>
              </span>
              <span className="text-ash">{formatEtb(it.unitPriceCents * it.quantity)}</span>
            </li>
          ))}
        </ul>
        <div className="border-charcoal mt-3 flex justify-between border-t pt-3 font-semibold">
          <span>Total · pay on {order.fulfillment === "delivery" ? "delivery" : "pickup"}</span>
          <span>{formatEtb(order.totalCents)}</span>
        </div>
      </div>
    </div>
  );
}
