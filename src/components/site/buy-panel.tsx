"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cart } from "@/lib/cart";
import { formatEtb, formatGrams } from "@/lib/money";
import type { CatalogProduct } from "@/api/types";

export function BuyPanel({ product }: { product: CatalogProduct }) {
  const firstInStock = product.variants.find((v) => v.inStock) ?? product.variants[0];
  const [variantId, setVariantId] = useState(firstInStock?.id);
  const [added, setAdded] = useState(false);
  const variant = product.variants.find((v) => v.id === variantId);

  if (!variant) return <p className="text-ash">This coffee is currently unavailable.</p>;

  function add() {
    if (!variant) return;
    cart.add({
      variantId: variant.id,
      productSlug: product.slug,
      productName: product.name,
      sizeGrams: variant.sizeGrams,
      priceCents: variant.priceCents,
      bagColor: product.bagColor,
    });
    setAdded(true);
  }

  return (
    <div className="flex flex-col gap-7">
      <fieldset>
        <legend className="text-ash mb-2.5 text-[13px]">Size</legend>
        <div className="grid grid-cols-3 gap-2.5">
          {product.variants.map((v) => {
            const selected = v.id === variantId;
            return (
              <button
                key={v.id}
                type="button"
                aria-pressed={selected}
                disabled={!v.inStock}
                onClick={() => {
                  setVariantId(v.id);
                  setAdded(false);
                }}
                className={`flex min-h-[72px] flex-col items-center justify-center rounded-2xl border text-[17px] font-semibold transition-colors disabled:opacity-40 ${selected ? "border-accent bg-accent/8" : "border-smoke hover:border-ash"}`}
              >
                {formatGrams(v.sizeGrams)}
                <span className="text-ash text-xs font-normal">
                  {v.inStock ? formatEtb(v.priceCents) : "Sold out"}
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <Button size="lg" variant="light" onClick={add} disabled={!variant.inStock}>
        {variant.inStock ? `Add to bag · ${formatEtb(variant.priceCents)}` : "Sold out"}
      </Button>
      <p aria-live="polite" className="-mt-4 min-h-6 text-center text-[15px]">
        {added && (
          <>
            Added to your bag.{" "}
            <Link href="/bag" className="text-accent hover:underline">
              View bag ›
            </Link>
          </>
        )}
      </p>

      <div className="border-charcoal text-ash grid grid-cols-3 gap-3 border-t pt-5 text-xs leading-snug">
        <span>
          <b className="text-mist font-semibold">Roasted to order</b>
          <br />
          Packed within 48 h
        </span>
        <span>
          <b className="text-mist font-semibold">Delivery or pickup</b>
          <br />
          Pay when you receive
        </span>
        <span>
          <b className="text-mist font-semibold">Order on Telegram</b>
          <br />
          Live updates in chat
        </span>
      </div>
    </div>
  );
}
