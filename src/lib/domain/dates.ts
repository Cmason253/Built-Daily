/**
 * Date utilities. Two concepts:
 *  - Instant: an ISO-8601 UTC string (stored as timestamptz).
 *  - DateKey: 'YYYY-MM-DD' calendar day in a specific person's time zone (stored as `date`).
 * DateKey arithmetic is done in UTC so it is DST-safe.
 */
export type DateKey = string;

const dateKeyFormatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string) {
  let f = dateKeyFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
    dateKeyFormatters.set(timeZone, f);
  }
  return f;
}

/** Calendar day of an instant in the given time zone. */
export function toDateKey(instant: Date | string, timeZone: string): DateKey {
  const d = typeof instant === "string" ? new Date(instant) : instant;
  return formatterFor(timeZone).format(d);
}

export function parseDateKey(key: DateKey): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDays(key: DateKey, days: number): DateKey {
  const d = parseDateKey(key);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Whole days from a to b (b - a). */
export function diffDays(a: DateKey, b: DateKey): number {
  return Math.round((parseDateKey(b).getTime() - parseDateKey(a).getTime()) / 86_400_000);
}

/** 0 = Sunday … 6 = Saturday */
export function weekdayOf(key: DateKey): number {
  return parseDateKey(key).getUTCDay();
}

export function dateRange(from: DateKey, to: DateKey): DateKey[] {
  const out: DateKey[] = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}

/** Monday-start week. */
export function startOfWeek(key: DateKey): DateKey {
  const wd = weekdayOf(key);
  return addDays(key, wd === 0 ? -6 : 1 - wd);
}

/** Wall-clock parts of an instant in a time zone. */
export function zonedParts(instant: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(instant);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute") };
}

/** UTC instant for a wall-clock time on a calendar day in a time zone (DST-aware). */
export function zonedTimeToUtc(key: DateKey, hhmm: string, timeZone: string): Date {
  const [h, m] = hhmm.split(":").map(Number);
  const [y, mo, d] = key.split("-").map(Number);
  // Start with the naive UTC guess, then correct by the zone offset (twice for DST edges).
  let guess = Date.UTC(y, mo - 1, d, h, m);
  for (let i = 0; i < 2; i++) {
    const p = zonedParts(new Date(guess), timeZone);
    const asIfUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    guess += Date.UTC(y, mo - 1, d, h, m) - asIfUtc;
  }
  return new Date(guess);
}

export function minutesOfDay(instant: Date, timeZone: string): number {
  const p = zonedParts(instant, timeZone);
  return p.hour * 60 + p.minute;
}

export function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

// ---------------------------------------------------------------------------
// Display helpers
// ---------------------------------------------------------------------------
export function formatTime(instant: Date | string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(
    typeof instant === "string" ? new Date(instant) : instant,
  );
}

export function formatDayLabel(instant: Date | string, timeZone: string, now: Date): string {
  const key = toDateKey(instant, timeZone);
  const today = toDateKey(now, timeZone);
  const delta = diffDays(today, key);
  if (delta === 0) return "Today";
  if (delta === 1) return "Tomorrow";
  if (delta === -1) return "Yesterday";
  return new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", month: "short", day: "numeric" }).format(
    typeof instant === "string" ? new Date(instant) : instant,
  );
}

export function formatDateKey(key: DateKey, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...opts }).format(parseDateKey(key));
}

export function formatLongDate(now: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone, weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(now);
}

/** "3h", "2d", "45m" — compact elapsed time. */
export function formatElapsed(fromIso: string, now: Date): string {
  const ms = Math.max(0, now.getTime() - new Date(fromIso).getTime());
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `${Math.max(mins, 1)}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

/** "in 3h", "in 2d" */
export function formatUntil(toIso: string, now: Date): string {
  const ms = new Date(toIso).getTime() - now.getTime();
  if (ms <= 0) return "now";
  const mins = Math.round(ms / 60_000);
  if (mins < 60) return `in ${mins}m`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `in ${hours}h`;
  return `in ${Math.round(hours / 24)}d`;
}

export function greetingFor(now: Date, timeZone: string): string {
  const h = zonedParts(now, timeZone).hour;
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}
