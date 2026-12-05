"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { browserApi, toFormError } from "@/api/browser";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { cart, useCart } from "@/lib/cart";
import { formatEtb, formatGrams } from "@/lib/money";

export function Checkout({
  deliveryFeeCents,
  freeDeliveryThresholdCents,
  pickupText,
  acceptingOrders,
  photos = {},
}: {
  deliveryFeeCents: number;
  freeDeliveryThresholdCents: number;
  pickupText: string;
  acceptingOrders: boolean;
  /** Coffee slug → photo URL, from the live catalogue. */
  photos?: Record<string, string>;
}) {
  const router = useRouter();
  const { lines, count, subtotalCents } = useCart();
  const [fulfillment, setFulfillment] = useState<"delivery" | "pickup">("delivery");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // One key per checkout attempt: retries after a network error reuse it, so no duplicate orders.
  // Created on first submit (never during prerender), then reused for retries.
  const idempotencyKey = useRef<string | null>(null);

  const free = freeDeliveryThresholdCents > 0 && subtotalCents >= freeDeliveryThresholdCents;
  const fee = fulfillment === "delivery" && !free ? deliveryFeeCents : 0;

  if (count === 0) {
    return (
      <div className="py-24 text-center">
        <h1 className="text-4xl font-bold tracking-[-0.035em]">Your bag is empty.</h1>
        <Link href="/#beans" className="text-accent mt-5 inline-block text-[17px] hover:underline">
          Choose your coffee ›
        </Link>
      </div>
    );
  }

  function submit(formData: FormData) {
    setErrors({});
    setMessage(null);
    idempotencyKey.current ??= crypto.randomUUID();
    const key = idempotencyKey.current;
    const text = (name: string) => String(formData.get(name) ?? "").trim();
    startTransition(async () => {
      try {
        const { data, error, response } = await browserApi.POST("/v1/orders", {
          body: {
            idempotencyKey: key,
            name: text("name"),
            phone: text("phone"),
            fulfillment,
            deliveryAddress: fulfillment === "delivery" ? text("deliveryAddress") : undefined,
            notes: text("notes") || undefined,
            items: lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
          },
        });
        if (data) {
          cart.clear();
          router.push(`/order/${data.code}?new=1`);
          return;
        }
        const failure = toFormError(error, response, ["name", "phone", "deliveryAddress", "notes"]);
        setErrors(failure.fields ?? {});
        setMessage(failure.message);
      } catch {
        // Network error: keep the same idempotency key so a retry can't create a second order.
        setMessage(toFormError(undefined).message);
      }
    });
  }

  return (
    <div className="grid gap-10 py-12 md:grid-cols-[1fr_380px] md:py-16">
      <div>
        <h1 className="text-[clamp(36px,5vw,48px)] font-bold tracking-[-0.035em]">Your bag.</h1>
        <ul className="divide-charcoal bg-graphite mt-6 divide-y overflow-hidden rounded-[20px]">
          {lines.map((l) => (
            <li key={l.variantId} className="flex items-center gap-4 p-4">
              <span
                className="relative size-14 shrink-0 overflow-hidden rounded-xl"
                style={{ background: l.bagColor }}
                aria-hidden
              >
                {photos[l.productSlug] && (
                  <Image
                    src={photos[l.productSlug]!}
                    alt=""
                    fill
                    sizes="56px"
                    className="object-cover"
                  />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[17px] font-semibold">{l.productName}</p>
                <p className="text-ash text-[13px]">
                  {formatGrams(l.sizeGrams)} · {formatEtb(l.priceCents)}
                </p>
              </div>
              <div className="bg-charcoal flex items-center rounded-full">
                <button
                  type="button"
                  aria-label={`Remove one ${l.productName}`}
                  onClick={() => cart.setQuantity(l.variantId, l.quantity - 1)}
                  className="h-9 w-11 text-lg"
                >
                  −
                </button>
                <span className="min-w-5 text-center font-semibold" aria-live="polite">
                  {l.quantity}
                </span>
                <button
                  type="button"
                  aria-label={`Add one ${l.productName}`}
                  onClick={() => cart.setQuantity(l.variantId, l.quantity + 1)}
                  className="h-9 w-11 text-lg"
                >
                  +
                </button>
              </div>
            </li>
          ))}
        </ul>

        <form action={submit} className="mt-10 flex flex-col gap-4" noValidate>
          <h2 className="text-[22px] font-bold tracking-[-0.03em]">How do you want it?</h2>
          <div
            role="group"
            aria-label="Delivery method"
            className="bg-graphite grid grid-cols-2 gap-1 rounded-2xl p-1"
          >
            {(["delivery", "pickup"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={fulfillment === m}
                onClick={() => setFulfillment(m)}
                className={`min-h-11 rounded-xl text-[15px] font-semibold capitalize ${fulfillment === m ? "bg-smoke text-mist" : "text-ash"}`}
              >
                {m}
              </button>
            ))}
          </div>
          {fulfillment === "delivery" ? (
            <Field tone="dark" label="Delivery address" error={errors.deliveryAddress}>
              <Input
                tone="dark"
                name="deliveryAddress"
                placeholder="Area, street, landmark"
                autoComplete="street-address"
              />
            </Field>
          ) : (
            <p className="bg-graphite text-ash rounded-2xl p-4 text-[15px]">
              Pickup at the LENS roastery · {pickupText}
            </p>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            <Field tone="dark" label="Name" error={errors.name}>
              <Input tone="dark" name="name" autoComplete="name" />
            </Field>
            <Field tone="dark" label="Phone" error={errors.phone}>
              <Input
                tone="dark"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="09…"
              />
            </Field>
          </div>
          <Field tone="dark" label="Notes (optional)" error={errors.notes}>
            <Textarea tone="dark" name="notes" rows={2} />
          </Field>

          {message && (
            <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-[15px] text-red-300">
              {message}
            </p>
          )}

          <div className="bg-graphite rounded-[20px] p-5 md:hidden">
            <Totals subtotal={subtotalCents} fee={fee} fulfillment={fulfillment} />
          </div>
          <Button type="submit" size="lg" disabled={pending || !acceptingOrders}>
            {!acceptingOrders
              ? "Online orders are paused"
              : pending
                ? "Placing order…"
                : `Place order · ${formatEtb(subtotalCents + fee)}`}
          </Button>
          <p className="text-fog text-center text-[13px]">
            Pay in cash on {fulfillment}. Online payment with Chapa is coming soon.
          </p>
        </form>
      </div>

      <aside className="bg-graphite hidden h-fit rounded-[20px] p-6 md:sticky md:top-20 md:block">
        <h2 className="text-[17px] font-semibold">Summary</h2>
        <div className="mt-4">
          <Totals subtotal={subtotalCents} fee={fee} fulfillment={fulfillment} />
        </div>
      </aside>
    </div>
  );
}

function Totals({
  subtotal,
  fee,
  fulfillment,
}: {
  subtotal: number;
  fee: number;
  fulfillment: string;
}) {
  return (
    <dl className="flex flex-col gap-2 text-[15px]">
      <div className="text-ash flex justify-between">
        <dt>Subtotal</dt>
        <dd>{formatEtb(subtotal)}</dd>
      </div>
      <div className="text-ash flex justify-between">
        <dt>{fulfillment === "delivery" ? "Delivery" : "Pickup"}</dt>
        <dd>{fee ? formatEtb(fee) : "Free"}</dd>
      </div>
      <div className="border-charcoal mt-1 flex justify-between border-t pt-3 text-[17px] font-semibold">
        <dt>Total</dt>
        <dd>{formatEtb(subtotal + fee)}</dd>
      </div>
    </dl>
  );
}
