import type { DateStr } from "../types";

function parse(d: DateStr): Date {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}

function fmt(d: Date): DateStr {
  return d.toISOString().slice(0, 10);
}

export function today(): DateStr {
  const n = new Date();
  return fmt(new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())));
}

export function addDays(d: DateStr, n: number): DateStr {
  const x = parse(d);
  x.setUTCDate(x.getUTCDate() + n);
  return fmt(x);
}

/** Inclusive list of days. Returns [] when end is before start. */
export function daysBetween(start: DateStr, end: DateStr): DateStr[] {
  const out: DateStr[] = [];
  if (!start || !end || end < start) return out;
  // Guard against a typo'd year producing thousands of day sections.
  for (let d = start; d <= end && out.length < 366; d = addDays(d, 1)) out.push(d);
  return out;
}

export function formatDay(d: DateStr): string {
  return parse(d).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatRange(start: DateStr, end: DateStr): string {
  const opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", timeZone: "UTC" };
  const s = parse(start).toLocaleDateString(undefined, opts);
  const e = parse(end).toLocaleDateString(undefined, { ...opts, year: "numeric" });
  return `${s} – ${e}`;
}
