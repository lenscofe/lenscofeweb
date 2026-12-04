"use client";

import { useSyncExternalStore } from "react";

/**
 * Client-side bag, persisted to localStorage and synced across tabs.
 * Prices here are for display only — the server re-prices every order from the database.
 */
export interface CartLine {
  variantId: string;
  productSlug: string;
  productName: string;
  sizeGrams: number;
  priceCents: number;
  bagColor: string;
  quantity: number;
}

const KEY = "lens.bag.v1";
const MAX_QTY = 50;
const EMPTY: CartLine[] = [];

let lines: CartLine[] = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as CartLine[]) : [];
    lines = Array.isArray(parsed)
      ? parsed.filter((l) => l && typeof l.variantId === "string" && l.quantity > 0)
      : [];
  } catch {
    lines = [];
  }
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    loaded = false;
    load();
    emit();
  });
}

function emit() {
  for (const l of listeners) l();
}

function commit(next: CartLine[]) {
  lines = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode / quota: the bag still works for this page view.
  }
  emit();
}

function subscribe(listener: () => void) {
  load();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function snapshot() {
  load();
  return lines;
}

export const cart = {
  add(line: Omit<CartLine, "quantity">, quantity = 1) {
    const existing = snapshot().find((l) => l.variantId === line.variantId);
    commit(
      existing
        ? snapshot().map((l) =>
            l.variantId === line.variantId
              ? { ...l, quantity: Math.min(MAX_QTY, l.quantity + quantity) }
              : l,
          )
        : [...snapshot(), { ...line, quantity: Math.min(MAX_QTY, quantity) }],
    );
  },
  setQuantity(variantId: string, quantity: number) {
    commit(
      quantity <= 0
        ? snapshot().filter((l) => l.variantId !== variantId)
        : snapshot().map((l) =>
            l.variantId === variantId ? { ...l, quantity: Math.min(MAX_QTY, quantity) } : l,
          ),
    );
  },
  clear() {
    commit([]);
  },
};

export function useCart() {
  const current = useSyncExternalStore(subscribe, snapshot, () => EMPTY);
  const count = current.reduce((n, l) => n + l.quantity, 0);
  const subtotalCents = current.reduce((n, l) => n + l.priceCents * l.quantity, 0);
  return { lines: current, count, subtotalCents };
}
