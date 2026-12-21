import { describe, expect, it } from "vitest";
import { formatEtb, formatGrams } from "./money";
import { liveHref, mainNav, pageNavItems, telegramHref } from "./site";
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

describe("menu links", () => {
  it("lead somewhere that exists whatever the homepage shows", () => {
    expect(mainNav("https://t.me/x").map((i) => i.href)).toEqual([
      "/beans",
      "/roasts",
      "/business",
      "https://t.me/x",
      "#visit-us",
    ]);
    // No Telegram set: no dead link.
    expect(mainNav(null).map((i) => i.label)).not.toContain("Telegram");
  });
  it("send links into homepage sections to the same places, and leave the rest alone", () => {
    expect(liveHref("/#roast", null)).toBe("/roasts");
    expect(liveHref("#visit", null)).toBe("#visit-us");
    expect(liveHref("/#telegram", "https://t.me/x")).toBe("https://t.me/x");
    for (const href of ["/bag", "/#story", "/#constructor", "https://a.com/#roast", "/x#roast"])
      expect(liveHref(href, null)).toBe(href);
  });
  it("find the shop's Telegram: the Mini App first, then the chat", () => {
    expect(telegramHref({ telegramUsername: "@lens" }, "bot")).toBe("https://t.me/bot?startapp");
    expect(telegramHref({ telegramUsername: "@lens" }, undefined)).toBe("https://t.me/lens");
    expect(telegramHref({ telegramUsername: " " }, undefined)).toBeNull();
  });
  it("list a custom page that replaces a built-in one only once", () => {
    const page = (slug: string) => ({
      slug,
      title: slug,
      description: "",
      showInNav: true,
      navLabel: "",
    });
    expect(pageNavItems([page("business"), page("story")]).map((i) => i.href)).toEqual(["/story"]);
  });
});
