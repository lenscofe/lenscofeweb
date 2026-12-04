import { describe, expect, it } from "vitest";
import { formatEtb, formatGrams } from "./money";
import { canTransition, nextStatus, statusFlow } from "./orders/status";

describe("money", () => {
  it("formats santim as ETB", () => {
    expect(formatEtb(125000)).toBe("1,250 ETB");
    expect(formatEtb(125050)).toBe("1,250.5 ETB");
  });
  it("formats grams", () => {
    expect(formatGrams(250)).toBe("250g");
    expect(formatGrams(1000)).toBe("1kg");
  });
});

describe("order status timeline", () => {
  it("shows the right steps per fulfilment", () => {
    expect(statusFlow("pickup")).toContain("ready_for_pickup");
    expect(statusFlow("delivery")).toContain("out_for_delivery");
    expect(nextStatus("packing", "pickup")).toBe("ready_for_pickup");
    expect(canTransition("completed", "cancelled", "pickup")).toBe(false);
  });
});

describe("toFormError", () => {
  const body = (fields: Record<string, string>) => ({
    error: { code: "validation_failed", message: "Please check the highlighted fields.", fields },
  });
  it("keeps the message when every problem has an input to highlight", async () => {
    const { toFormError } = await import("@/api/browser");
    expect(toFormError(body({ phone: "Bad phone" }), undefined, ["phone"]).message).toBe(
      "Please check the highlighted fields.",
    );
  });
  it("spells out problems the form can't highlight", async () => {
    const { toFormError } = await import("@/api/browser");
    const r = toFormError(body({ phone: "Bad phone", items: "Your bag is empty" }), undefined, [
      "phone",
    ]);
    expect(r.message).toBe("Please check the highlighted fields. Your bag is empty");
    expect(r.fields?.phone).toBe("Bad phone");
  });
});
