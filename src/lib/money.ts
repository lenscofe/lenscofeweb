/** All money is stored and computed as integer santim (1 ETB = 100 santim). */

const formatter = new Intl.NumberFormat("en-ET", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** 125000 → "1,250 ETB" */
export function formatEtb(cents: number): string {
  return `${formatter.format(cents / 100)} ETB`;
}

export function formatGrams(grams: number): string {
  return grams >= 1000 && grams % 1000 === 0 ? `${grams / 1000}kg` : `${grams}g`;
}
