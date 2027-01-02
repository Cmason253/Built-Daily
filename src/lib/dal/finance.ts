import "server-only";
import { notFound } from "next/navigation";
import type { Viewer } from "../auth/viewer";
import { getNow } from "../config/env";
import { getCrmStore } from "../crm/store";
import { computeFunnel, type Funnel } from "../domain/crm";
import { toDateKey, type DateKey } from "../domain/dates";
import { resolveRange, summarizeFinance, workload, type FinanceSummary, type RangePreset } from "../domain/finance";
import { isOnboarding } from "../domain/onboarding";
import type { Payment } from "../domain/types";
import { getRepository } from "../repo";

export interface FinanceView {
  today: DateKey;
  timezone: string;
  preset: RangePreset | "custom";
  summary: FinanceSummary;
  funnel: Funnel;
  workload: ReturnType<typeof workload>;
  /** Membership is behind a feature flag; MRR stays 0 until it launches. */
  mrrCents: number;
  /** "all": the whole business (admin). "mine": only the viewer's current clients. */
  scope: "all" | "mine";
}

/**
 * Administrator only (payments RLS also limits rows to the admin). Anyone else gets "not found".
 * Returns every payment row too, for the CSV export.
 */
export async function loadFinance(viewer: Viewer, params: { range?: string; from?: string; to?: string; scope?: string }): Promise<FinanceView & { payments: Payment[]; clientNames: Record<string, string> }> {
  if (!viewer.isAdmin) {
    if (!viewer.roles.includes("mentor")) notFound();
    return loadMentorCollections(viewer, params);
  }
  if (params.scope === "mine") return loadMentorCollections(viewer, params);
  const repo = await getRepository();
  const settings = await repo.getMentorSettings(viewer.id);
  const tz = settings.timezone;
  const today = toDateKey(getNow(), tz);
  const { range, preset } = resolveRange(params, today);
  const ids = await repo.listAllClientIds();
  const crm = await getCrmStore({ id: viewer.id, isAdmin: true });
  const [datasets, leads, activities] = await Promise.all([
    repo.loadClients(ids, { includePrivateNotes: true, includePayments: true }),
    crm.listLeads(),
    crm.listActivities(),
  ]);
  const clientNames = Object.fromEntries(datasets.map((d) => [d.profile.id, d.profile.fullName]));
  const payments = datasets.flatMap((d) => d.payments ?? []);
  const active = datasets.filter((d) => !["graduated", "paused"].includes(d.clientProfile.status) && !isOnboarding(d.onboarding));
  const logged = datasets.flatMap((d) => (d.sessions ?? [])
    .filter((s) => s.status === "completed" && s.completedAt && s.loggedMinutes)
    .map((s) => ({ clientId: d.profile.id, completedOn: toDateKey(s.completedAt!, tz), minutes: s.loggedMinutes! })));
  return {
    today, timezone: tz, preset,
    summary: summarizeFinance({ payments, clientNames, range, timezone: tz }),
    funnel: computeFunnel(leads, activities),
    workload: workload({ loggedMinutes: logged, activeClients: active.length, today }),
    mrrCents: 0, scope: "all",
    payments, clientNames,
  };
}

/**
 * A mentor's own view: payments from the clients currently assigned to them. Payments RLS allows a
 * mentor those rows only. No CRM, no private notes, no CSV export.
 */
async function loadMentorCollections(viewer: Viewer, params: { range?: string; from?: string; to?: string }): Promise<FinanceView & { payments: Payment[]; clientNames: Record<string, string> }> {
  const repo = await getRepository();
  const settings = await repo.getMentorSettings(viewer.id);
  const tz = settings.timezone;
  const today = toDateKey(getNow(), tz);
  const { range, preset } = resolveRange(params, today);
  const ids = await repo.listClientIdsForMentor(viewer.id);
  const datasets = ids.length ? await repo.loadClients(ids, { includePrivateNotes: false, includePayments: true }) : [];
  const clientNames = Object.fromEntries(datasets.map((d) => [d.profile.id, d.profile.fullName]));
  const payments = datasets.flatMap((d) => d.payments ?? []);
  const active = datasets.filter((d) => !["graduated", "paused"].includes(d.clientProfile.status) && !isOnboarding(d.onboarding));
  return {
    today, timezone: tz, preset,
    summary: summarizeFinance({ payments, clientNames, range, timezone: tz }),
    funnel: computeFunnel([], []),
    workload: workload({ loggedMinutes: [], activeClients: active.length, today }),
    mrrCents: 0, scope: "mine",
    payments, clientNames,
  };
}
