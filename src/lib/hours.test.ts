import { describe, expect, it } from "vitest";
import { isOpenNow, parseOpeningHours } from "./hours";

/** A moment in Addis Ababa time (UTC+3). 2026-12-07 is a Monday. */
const addis = (isoLocal: string) => new Date(`${isoLocal}+03:00`);

describe("parseOpeningHours", () => {
  it("reads the default format", () => {
    expect(parseOpeningHours("Mon–Sat · 8:00–19:00")).toEqual([
      { days: [1, 2, 3, 4, 5, 6], open: 480, close: 1140 },
    ]);
  });

  it("reads several parts, closed days, full day names, am/pm and 'to'", () => {
    expect(parseOpeningHours("Monday to Friday 7:30am to 6pm; Sat 9-14, Sun closed")).toEqual([
      { days: [1, 2, 3, 4, 5], open: 450, close: 1080 },
      { days: [6], open: 540, close: 840 },
      { days: [0], open: null, close: null },
    ]);
    expect(parseOpeningHours("Daily 08:00-20:00")?.[0].days).toHaveLength(7);
  });

  it("wraps day ranges across the weekend", () => {
    expect(parseOpeningHours("Sat-Mon 9:00-12:00")?.[0].days).toEqual([6, 0, 1]);
  });

  it("returns null for anything it cannot read for sure", () => {
    expect(parseOpeningHours("")).toBeNull();
    expect(parseOpeningHours("Open most days")).toBeNull();
    expect(parseOpeningHours("Mon–Sat 2:00–1:00")).toBeNull(); // Ethiopian clock / overnight
    expect(parseOpeningHours("Mon–Sat 8:00–19:00, call ahead")).toBeNull();
    expect(parseOpeningHours("Mon 25:00-26:00")).toBeNull();
    expect(parseOpeningHours("Mon 8:75-9:00")).toBeNull();
    expect(parseOpeningHours("Mon–Sat 2:00–12:00")).toBeNull(); // Ethiopian clock, 8am–6pm
    expect(parseOpeningHours("Daily 7–11pm")).toBeNull(); // 7am or 7pm?
    expect(parseOpeningHours("Daily 7am–11pm")?.[0]).toMatchObject({ open: 420, close: 1380 });
  });
});

describe("isOpenNow", () => {
  const hours = "Mon–Sat · 8:00–19:00";
  it("uses Addis Ababa time", () => {
    expect(isOpenNow(hours, addis("2026-12-07T08:00:00"))).toBe(true);
    expect(isOpenNow(hours, addis("2026-12-07T18:59:00"))).toBe(true);
    expect(isOpenNow(hours, addis("2026-12-07T19:00:00"))).toBe(false);
    expect(isOpenNow(hours, addis("2026-12-07T07:59:00"))).toBe(false);
    expect(isOpenNow(hours, addis("2026-12-06T12:00:00"))).toBe(false); // Sunday
    // 06:00 UTC on Monday is 09:00 in Addis
    expect(isOpenNow(hours, new Date("2026-12-07T06:00:00Z"))).toBe(true);
  });

  it("later parts override earlier ones and unreadable hours give null", () => {
    expect(isOpenNow("Daily 8:00-19:00, Sun closed", addis("2026-12-06T12:00:00"))).toBe(false);
    expect(isOpenNow("Whenever", addis("2026-12-07T12:00:00"))).toBeNull();
    expect(isOpenNow("Daily 8:00-19:00, Sun 10-14", addis("2026-12-06T09:00:00"))).toBe(false);
  });

  it("adds up split shifts for the same days", () => {
    const split = "Mon-Fri 8-12, Mon-Fri 14-18";
    expect(isOpenNow(split, addis("2026-12-07T09:00:00"))).toBe(true);
    expect(isOpenNow(split, addis("2026-12-07T13:00:00"))).toBe(false);
    expect(isOpenNow(split, addis("2026-12-07T15:00:00"))).toBe(true);
  });
});
