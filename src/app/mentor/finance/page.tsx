import type { Metadata } from "next";
import { Download } from "lucide-react";
import Link from "next/link";
import { RevenueBars } from "@/components/charts/charts";
import { WorkloadCalculator } from "@/components/finance/workload-calculator";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { requireStaff } from "@/lib/auth/viewer";
import { loadFinance } from "@/lib/dal/finance";
import { formatCents } from "@/lib/domain/crm";
import { formatDateKey } from "@/lib/domain/dates";
import { PRODUCT_LABELS, RANGE_PRESETS, type ProductKind } from "@/lib/domain/finance";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Finance · BUILT DAILY" };

const pct = (v: number | null) => (v === null ? "–" : `${v}%`);
const long = (k: string) => formatDateKey(k, { month: "short", day: "numeric", year: "numeric" });

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ range?: string; from?: string; to?: string; scope?: string }> }) {
  const viewer = await requireStaff();
  const params = await searchParams;
  const f = await loadFinance(viewer, params);
  const s = f.summary;
  const qs = new URLSearchParams({ from: s.range.from, to: s.range.to }).toString();
  const hours = f.workload.hoursPerWeek * (f.workload.days / 7);
  const mentorshipInWindow = s.collected.byKind.mentorship;
  const stats = [
    { label: "Collected", value: formatCents(s.collected.totalCents), sub: `${s.collected.payments} payment${s.collected.payments === 1 ? "" : "s"}, net of refunds` },
    { label: "Contracted, not yet paid", value: formatCents(s.contracted.totalCents), sub: `${s.contracted.installments} upcoming installment${s.contracted.installments === 1 ? "" : "s"}` },
    { label: "Failed payments", value: formatCents(s.failed.totalCents), sub: s.failed.count ? `${s.failed.count} to follow up` : "None", warn: s.failed.count > 0 },
    { label: "Refunded", value: formatCents(s.collected.refundedCents), sub: "Of payments in this period" },
  ];
  const mine = f.scope === "mine";
  const scopeQs = mine && viewer.isAdmin ? "&scope=mine" : "";
  if (mine) stats[1] = { label: "Still to come", value: formatCents(s.contracted.totalCents), sub: `${s.contracted.installments} scheduled payment${s.contracted.installments === 1 ? "" : "s"}` };
  const kinds = (Object.keys(PRODUCT_LABELS) as ProductKind[]).filter((k) => k !== "membership" || s.collected.byKind.membership > 0);

  return (
    <div className="space-y-6 animate-fade-up">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{mine ? "Your clients" : "Administrator"}</p>
          <h1 className="display mt-1 text-2xl md:text-3xl">Finance</h1>
          <p className="mt-1 text-sm text-muted">{long(s.range.from)} – {long(s.range.to)}. {mine
            ? "What your current clients have paid and what's still scheduled."
            : "Collected is money received; contracted is agreed but not yet paid."}</p>
        </div>
        {!mine && <Button asChild variant="secondary"><a href={`/api/finance/export?${qs}`} download><Download />Export CSV</a></Button>}
      </header>

      {viewer.isAdmin && (
        <nav aria-label="Whose numbers" className="inline-flex rounded-full border border-line p-0.5 text-xs">
          <Link href="/mentor/finance" aria-current={!mine ? "page" : undefined} className={cn("rounded-full px-3 py-1.5", !mine ? "bg-gold-soft text-gold" : "text-muted hover:text-fg")}>Whole business</Link>
          <Link href="/mentor/finance?scope=mine" aria-current={mine ? "page" : undefined} className={cn("rounded-full px-3 py-1.5", mine ? "bg-gold-soft text-gold" : "text-muted hover:text-fg")}>My clients</Link>
        </nav>
      )}

      <nav aria-label="Date range" className="flex flex-wrap items-end gap-2">
        {Object.entries(RANGE_PRESETS).map(([key, label]) => (
          <Link key={key} href={`/mentor/finance?range=${key}${scopeQs}`} aria-current={f.preset === key ? "page" : undefined}
            className={cn("rounded-full border px-3 py-1.5 text-xs", f.preset === key ? "border-gold/60 bg-gold-soft text-gold" : "border-line text-muted hover:text-fg")}>
            {label}
          </Link>
        ))}
        <form method="get" className="flex flex-wrap items-end gap-2">
          <div className="space-y-1"><Label htmlFor="from" className="text-[11px]">From</Label><Input id="from" name="from" type="date" defaultValue={s.range.from} max={f.today} className="h-8 w-40" /></div>
          <div className="space-y-1"><Label htmlFor="to" className="text-[11px]">To</Label><Input id="to" name="to" type="date" defaultValue={s.range.to} max={f.today} className="h-8 w-40" /></div>
          {scopeQs && <input type="hidden" name="scope" value="mine" />}
          <Button type="submit" size="sm" variant={f.preset === "custom" ? "primary" : "secondary"}>Apply</Button>
        </form>
      </nav>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((x) => (
          <div key={x.label} className="rounded-2xl border border-line bg-card px-4 py-3.5">
            <p className="text-xs text-muted">{x.label}</p>
            <p className={cn("display tabular mt-1 text-2xl", x.warn && "text-warning")}>{x.value}</p>
            <p className="mt-0.5 text-[11px] text-subtle">{x.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section aria-labelledby="monthly-h" className="rounded-2xl border border-line bg-card p-4 lg:col-span-2">
          <h2 id="monthly-h" className="text-sm font-semibold">Collected by month</h2>
          <p className="text-[11px] text-muted">Net of refunds, 12 months to {formatDateKey(s.range.to, { month: "long", year: "numeric" })}</p>
          <div className="mt-3"><RevenueBars data={s.monthly} ariaLabel="Collected by month" /></div>
        </section>

        <section aria-labelledby="program-h" className="rounded-2xl border border-line bg-card p-4">
          <h2 id="program-h" className="text-sm font-semibold">Revenue by program</h2>
          <p className="text-[11px] text-muted">Collected in this period</p>
          <ul className="mt-3 space-y-2.5">
            {kinds.map((k) => (
              <li key={k} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-muted">{PRODUCT_LABELS[k]}</span>
                <span className="tabular">{formatCents(s.collected.byKind[k])}</span>
              </li>
            ))}
          </ul>
          {!mine && <div className="mt-4 space-y-2 border-t border-line pt-3 text-sm">
            <div className="flex justify-between gap-3"><span className="text-muted">Monthly recurring</span><span className="tabular">{formatCents(f.mrrCents)}</span></div>
            <p className="text-[11px] text-subtle">Brotherhood membership isn&apos;t launched yet, so there are no subscriptions.</p>
          </div>}
        </section>
      </div>

      {!mine && <div className="grid gap-4 lg:grid-cols-3">
        <section aria-labelledby="conv-h" className="rounded-2xl border border-line bg-card p-4">
          <h2 id="conv-h" className="text-sm font-semibold">Acquisition</h2>
          <dl className="mt-3 space-y-2.5 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-muted">Pipeline leads (all time)</dt><dd className="tabular">{f.funnel.total}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Leads enrolled</dt><dd className="tabular">{f.funnel.enrolled}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Lead → enrolled</dt><dd className="tabular text-gold">{pct(f.funnel.leadToEnrolled)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Average client value</dt><dd className="tabular">{s.averageClientValueCents === null ? "–" : formatCents(s.averageClientValueCents)}</dd></div>
          </dl>
          <p className="mt-3 text-[11px] text-subtle">Average client value is collected plus contracted, across {s.payingClients} mentorship client{s.payingClients === 1 ? "" : "s"}.</p>
        </section>

        <section aria-labelledby="work-h" className="rounded-2xl border border-line bg-card p-4 lg:col-span-2">
          <h2 id="work-h" className="text-sm font-semibold">Coaching workload</h2>
          <div className="mt-3 grid grid-cols-3 gap-3 text-sm">
            <div><p className="text-xs text-muted">Active clients</p><p className="display tabular text-xl">{f.workload.activeClients}</p></div>
            <div><p className="text-xs text-muted">Logged, last 4 weeks</p><p className="display tabular text-xl">{hours.toFixed(1)} h</p></div>
            <div><p className="text-xs text-muted">Mentorship $ per hour</p><p className="display tabular text-xl">{hours > 0 && f.preset !== "all" ? formatCents(Math.round(mentorshipInWindow / Math.max(hours, 1))) : "–"}</p></div>
          </div>
          <div className="mt-4 border-t border-line pt-4">
            <WorkloadCalculator perClientHoursPerWeek={f.workload.perClientHoursPerWeek} activeClients={f.workload.activeClients} />
          </div>
        </section>
      </div>}

      <section aria-labelledby="clients-h" className="rounded-2xl border border-line bg-card p-4">
        <h2 id="clients-h" className="text-sm font-semibold">Revenue by client</h2>
        <p className="text-[11px] text-muted">All time</p>
        {s.byClient.length === 0 ? (
          <p className="mt-4 text-sm text-muted">{mine ? "No payments from your clients yet. They appear here as soon as one of your clients enrolls." : "No payments yet. They appear here as soon as a client enrolls."}</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th scope="col" className="py-2 pr-3 font-normal">Client</th>
                  <th scope="col" className="py-2 pr-3 text-right font-normal">Collected</th>
                  <th scope="col" className="py-2 pr-3 text-right font-normal">{mine ? "Still to come" : "Contracted"}</th>
                  <th scope="col" className="py-2 pr-3 text-right font-normal">Failed</th>
                  <th scope="col" className="py-2 text-right font-normal">Refunded</th>
                </tr>
              </thead>
              <tbody>
                {s.byClient.map((c) => (
                  <tr key={c.clientId} className="border-b border-line/60 last:border-0">
                    <th scope="row" className="py-2 pr-3 text-left font-normal"><Link href={`/mentor/clients/${c.clientId}`} className="hover:text-gold">{c.name}</Link></th>
                    <td className="tabular py-2 pr-3 text-right">{formatCents(c.collectedCents)}</td>
                    <td className="tabular py-2 pr-3 text-right text-muted">{formatCents(c.contractedCents)}</td>
                    <td className={cn("tabular py-2 pr-3 text-right", c.failedCents ? "text-warning" : "text-muted")}>{formatCents(c.failedCents)}</td>
                    <td className="tabular py-2 text-right text-muted">{formatCents(c.refundedCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {mine && <p className="text-[11px] text-subtle">Shows clients currently assigned to you. Your pay is settled with BUILT DAILY separately.</p>}
      <p className="text-[11px] text-subtle">Figures come from payments recorded by Stripe. Sales tax is not included. This is a management view, not accounting or tax advice; confirm year-end numbers with your accountant.</p>
    </div>
  );
}
