import { addDays, toDateKey, type DateKey } from "./dates";
import type { Payment } from "./types";

/**
 * Financial dashboard math. Pure functions over payment rows. "Collected" is money actually received
 * (succeeded, net of refunds), dated by when it was paid. "Contracted" is money agreed but not yet
 * received (scheduled or pending installments). Failed payments are shown separately as at risk.
 */

export type ProductKind = Payment["productKind"];
export const PRODUCT_LABELS: Record<ProductKind, string> = {
  discovery_session: "Discovery sessions",
  mentorship: "Eight-week mentorship",
  membership: "Brotherhood membership",
  custom: "Custom",
};

export const RANGE_PRESETS = {
  month: "This month",
  last_month: "Last month",
  "90d": "Last 90 days",
  ytd: "Year to date",
  all: "All time",
} as const;
export type RangePreset = keyof typeof RANGE_PRESETS;

export interface DateRange { from: DateKey; to: DateKey }

const EARLIEST: DateKey = "2020-01-01";

export function presetRange(preset: RangePreset, today: DateKey): DateRange {
  const [y, m] = today.split("-").map(Number);
  const first = `${today.slice(0, 7)}-01`;
  switch (preset) {
    case "month": return { from: first, to: today };
    case "last_month": {
      const end = addDays(first, -1);
      return { from: `${end.slice(0, 7)}-01`, to: end };
    }
    case "90d": return { from: addDays(today, -89), to: today };
    case "ytd": return { from: `${y}-01-01`, to: today };
    case "all": return { from: EARLIEST, to: today };
  }
  void m;
}

/** Reads ?range= or ?from=&to= (custom). Invalid or reversed input falls back to this month. */
export function resolveRange(params: { range?: string; from?: string; to?: string }, today: DateKey): { range: DateRange; preset: RangePreset | "custom" } {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (params.from && params.to && iso.test(params.from) && iso.test(params.to) && params.from <= params.to) {
    return { range: { from: params.from, to: params.to > today ? today : params.to }, preset: "custom" };
  }
  const preset = (params.range && params.range in RANGE_PRESETS ? params.range : "month") as RangePreset;
  return { range: presetRange(preset, today), preset };
}

const refunded = (p: Payment) => p.refundedAmountCents ?? 0;
const wasPaid = (p: Payment) => !!p.paidAt && ["succeeded", "refunded", "partially_refunded"].includes(p.status);
/** Money kept from a payment: what was paid minus anything refunded. */
export const netCents = (p: Payment) => (wasPaid(p) ? Math.max(0, p.amountCents - refunded(p)) : 0);
const isContracted = (p: Payment) => p.status === "scheduled" || p.status === "pending";
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export interface ClientRevenue {
  clientId: string;
  name: string;
  collectedCents: number;
  contractedCents: number;
  failedCents: number;
  refundedCents: number;
}

export interface FinanceSummary {
  range: DateRange;
  collected: { totalCents: number; grossCents: number; refundedCents: number; byKind: Record<ProductKind, number>; payments: number };
  /** Agreed future payments (all dates, not limited to the range). */
  contracted: { totalCents: number; installments: number; dueInRangeCents: number };
  failed: { totalCents: number; count: number };
  byClient: ClientRevenue[];
  /** Net collected per month for the 12 months ending with the range's last month. */
  monthly: { month: string; label: string; cents: number }[];
  /** All-time collected + contracted, divided by clients who bought the mentorship. */
  averageClientValueCents: number | null;
  payingClients: number;
}

export function summarizeFinance(input: { payments: Payment[]; clientNames: Record<string, string>; range: DateRange; timezone: string }): FinanceSummary {
  const { payments, range, timezone } = input;
  const paidOn = (p: Payment) => (p.paidAt ? toDateKey(p.paidAt, timezone) : null);
  const inRange = (k: DateKey | null) => !!k && k >= range.from && k <= range.to;

  const paidInRange = payments.filter((p) => wasPaid(p) && inRange(paidOn(p)));
  const byKind: Record<ProductKind, number> = { discovery_session: 0, mentorship: 0, membership: 0, custom: 0 };
  for (const p of paidInRange) byKind[p.productKind] += netCents(p);

  const contracted = payments.filter(isContracted);
  const failed = payments.filter((p) => p.status === "failed");

  const clients = new Map<string, ClientRevenue>();
  for (const p of payments) {
    const c = clients.get(p.clientId) ?? { clientId: p.clientId, name: input.clientNames[p.clientId] ?? "Former client", collectedCents: 0, contractedCents: 0, failedCents: 0, refundedCents: 0 };
    c.collectedCents += netCents(p);
    c.refundedCents += wasPaid(p) ? refunded(p) : 0;
    if (isContracted(p)) c.contractedCents += p.amountCents;
    if (p.status === "failed") c.failedCents += p.amountCents;
    clients.set(p.clientId, c);
  }
  const byClient = [...clients.values()].sort((a, b) => b.collectedCents + b.contractedCents - (a.collectedCents + a.contractedCents) || a.name.localeCompare(b.name));

  const end = range.to.slice(0, 7);
  const months: string[] = [];
  let cursor = `${end}-01`;
  for (let i = 0; i < 12; i++) {
    months.unshift(cursor.slice(0, 7));
    cursor = `${addDays(cursor, -1).slice(0, 7)}-01`;
  }
  const monthly = months.map((m) => ({
    month: m,
    label: new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }),
    cents: sum(payments.filter((p) => wasPaid(p) && paidOn(p)?.startsWith(m)).map(netCents)),
  }));

  const mentorshipBuyers = new Set(payments.filter((p) => p.productKind === "mentorship" && (wasPaid(p) || isContracted(p))).map((p) => p.clientId));
  const lifetime = sum(payments.filter((p) => mentorshipBuyers.has(p.clientId)).map((p) => netCents(p) + (isContracted(p) ? p.amountCents : 0)));

  return {
    range,
    collected: {
      totalCents: sum(paidInRange.map(netCents)),
      grossCents: sum(paidInRange.map((p) => p.amountCents)),
      refundedCents: sum(paidInRange.map(refunded)),
      byKind,
      payments: paidInRange.length,
    },
    contracted: {
      totalCents: sum(contracted.map((p) => p.amountCents)),
      installments: contracted.length,
      dueInRangeCents: sum(contracted.filter((p) => inRange(p.dueDate)).map((p) => p.amountCents)),
    },
    failed: { totalCents: sum(failed.map((p) => p.amountCents)), count: failed.length },
    byClient,
    monthly,
    averageClientValueCents: mentorshipBuyers.size ? Math.round(lifetime / mentorshipBuyers.size) : null,
    payingClients: mentorshipBuyers.size,
  };
}

/** Coaching hours actually logged over the last `days`, scaled to a week. */
export function workload(input: { loggedMinutes: { clientId: string; completedOn: DateKey; minutes: number }[]; activeClients: number; today: DateKey; days?: number }) {
  const days = input.days ?? 28;
  const from = addDays(input.today, -(days - 1));
  const recent = input.loggedMinutes.filter((s) => s.completedOn >= from && s.completedOn <= input.today);
  const minutes = sum(recent.map((s) => s.minutes));
  const weeks = days / 7;
  const hoursPerWeek = minutes / 60 / weeks;
  const coached = new Set(recent.map((s) => s.clientId)).size;
  const perClientHoursPerWeek = coached ? hoursPerWeek / coached : null;
  return { days, sessions: recent.length, minutes, hoursPerWeek, perClientHoursPerWeek, activeClients: input.activeClients };
}

/** One CSV cell. Quotes everything and neutralises spreadsheet formulas (=, +, -, @, tab, CR). */
export function csvCell(v: string | number | null | undefined): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export const dollars = (cents: number) => (cents / 100).toFixed(2);
