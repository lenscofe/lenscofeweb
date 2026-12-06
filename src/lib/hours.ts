/**
 * Reads the free-text opening hours from shop settings (e.g. "Mon–Sat · 8:00–19:00") so the footer
 * can say "Open now". Only clear, Western-clock formats are understood; anything else returns null
 * and the footer simply shows the text. Never guesses: one unreadable part makes the whole thing null.
 */

export interface OpeningRule {
  /** 0 = Sunday … 6 = Saturday */
  days: number[];
  /** Minutes after midnight; null = closed that day. */
  open: number | null;
  close: number | null;
}

const DAY_INDEX: Record<string, number> = {
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
};

const DAY = "(sun|mon|tue|wed|thu|fri|sat)[a-z]*\\.?";
const TIME = "(\\d{1,2})(?:[:.](\\d{2}))?\\s*(am|pm)?";
const SEGMENT = new RegExp(
  `^(?:(daily|every\\s*day|everyday)|${DAY}(?:\\s*-\\s*${DAY})?)\\s*:?\\s*(?:(closed)|${TIME}\\s*-\\s*${TIME})$`,
);

function toMinutes(h: string, m: string | undefined, ampm: string | undefined): number | null {
  let hour = Number(h);
  const minute = m ? Number(m) : 0;
  if (minute > 59) return null;
  if (ampm) {
    if (hour < 1 || hour > 12) return null;
    if (ampm === "pm" && hour !== 12) hour += 12;
    if (ampm === "am" && hour === 12) hour = 0;
  } else if (hour > 24) return null;
  const total = hour * 60 + minute;
  return total > 24 * 60 ? null : total;
}

function dayRange(from: number, to: number): number[] {
  const days: number[] = [];
  for (let d = from; ; d = (d + 1) % 7) {
    days.push(d);
    if (d === to) return days;
  }
}

export function parseOpeningHours(text: string): OpeningRule[] | null {
  const normalised = text
    .toLowerCase()
    .replace(/[–—‒]/g, "-")
    .replace(/\s+to\s+/g, "-")
    .replace(/[·|]/g, " ")
    .trim();
  if (!normalised) return null;
  const rules: OpeningRule[] = [];
  for (const raw of normalised.split(/[,;\n]+/)) {
    const part = raw.replace(/\s+/g, " ").trim();
    if (!part) continue;
    const m = SEGMENT.exec(part);
    if (!m) return null;
    const [, daily, d1, d2, closed, h1, m1, ap1, h2, m2, ap2] = m;
    const days = daily
      ? [0, 1, 2, 3, 4, 5, 6]
      : d2
        ? dayRange(DAY_INDEX[d1], DAY_INDEX[d2])
        : [DAY_INDEX[d1]];
    if (closed) {
      rules.push({ days, open: null, close: null });
      continue;
    }
    // "7–11pm" could mean 7am or 7pm: only read am/pm when both times have it.
    if (Boolean(ap1) !== Boolean(ap2)) return null;
    const open = toMinutes(h1, m1, ap1);
    const close = toMinutes(h2, m2, ap2);
    // Overnight or Ethiopian-clock hours (e.g. 2:00–1:00) can't be read safely.
    if (open === null || close === null || close <= open) return null;
    // Without am/pm, a time before 6:00 is most likely the Ethiopian clock (2:00 = 8 in the morning).
    if (!ap1 && (open < 6 * 60 || close < 6 * 60)) return null;
    rules.push({ days, open, close });
  }
  return rules.length ? rules : null;
}

/** Weekday and minutes after midnight in Addis Ababa (UTC+3, no daylight saving). */
export function addisClock(now: Date): { day: number; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Addis_Ababa",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return {
    day: DAY_INDEX[get("weekday").toLowerCase().slice(0, 3)],
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

/**
 * true / false when the hours can be read; null when they can't. A later part for the same day
 * replaces earlier ones ("Daily 8-19, Sun closed"), except parts for exactly the same days in a row,
 * which add up (split shifts: "Mon-Fri 8-12, Mon-Fri 14-18").
 */
export function isOpenNow(text: string, now: Date): boolean | null {
  const rules = parseOpeningHours(text);
  if (!rules) return null;
  const { day, minutes } = addisClock(now);
  let open = false;
  let previousDays: string | null = null;
  for (const rule of rules) {
    if (!rule.days.includes(day)) continue;
    const inside =
      rule.open !== null && rule.close !== null && minutes >= rule.open && minutes < rule.close;
    const days = rule.days.join();
    open = days === previousDays ? open || inside : inside;
    previousDays = days;
  }
  return open;
}
