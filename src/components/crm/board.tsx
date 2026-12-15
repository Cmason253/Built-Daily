"use client";
import { CalendarClock, GripVertical } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { NativeSelect } from "@/components/ui/input";
import { formatDateKey } from "@/lib/domain/dates";
import { ACTIVITY_LABELS, formatCents, LEAD_STAGES, reorderColumn, type LeadStage } from "@/lib/domain/crm";
import type { PipelineCard } from "@/lib/dal/crm";
import { moveLead } from "@/server/crm-actions";

type Columns = Record<LeadStage, PipelineCard[]>;

function relative(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days}d ago`;
}

/** Moves a card locally (optimistic) so the board responds instantly; the server confirms. */
function applyMove(cols: Columns, id: string, to: LeadStage, beforeId: string | null): Columns {
  const card = Object.values(cols).flat().find((c) => c.id === id);
  if (!card) return cols;
  const next = Object.fromEntries(Object.entries(cols).map(([k, list]) => [k, list.filter((c) => c.id !== id)])) as Columns;
  const order = reorderColumn(next[to].map((c) => c.id), id, beforeId);
  const byId = new Map([...next[to], { ...card, stage: to }].map((c) => [c.id, c]));
  next[to] = order.map((cid) => byId.get(cid)!);
  return next;
}

export function PipelineBoard({ columns: initial }: { columns: Columns }) {
  const router = useRouter();
  const [cols, setCols] = useState(initial);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<{ stage: LeadStage; beforeId: string | null } | null>(null);
  const [, start] = useTransition();
  // Fresh server data (after a refresh) replaces the optimistic board.
  const [synced, setSynced] = useState(initial);
  if (synced !== initial) { setSynced(initial); setCols(initial); }

  function move(id: string, to: LeadStage, beforeId: string | null) {
    const before = cols;
    setCols((c) => applyMove(c, id, to, beforeId));
    start(async () => {
      try {
        const res = await moveLead({ leadId: id, stage: to, beforeId });
        if (!res.ok) { setCols(before); toast.error(res.error); return; }
        if (res.message) toast.success(res.message);
        router.refresh();
      } catch {
        setCols(before);
        toast.error("Connection problem. Please try again.");
      }
    });
  }

  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-4 md:-mx-0 md:px-0" aria-label="Sales pipeline">
      <div className="flex min-w-max gap-3">
        {LEAD_STAGES.map((s) => {
          const list = cols[s.key];
          const total = list.reduce((sum, c) => sum + (c.estimatedValueCents ?? 0), 0);
          const isOver = over?.stage === s.key;
          return (
            <section key={s.key} aria-label={s.label}
              className={`flex w-[272px] shrink-0 flex-col rounded-2xl border bg-surface/60 transition-colors ${isOver ? "border-gold/60 bg-gold-soft/40" : "border-line"}`}
              onDragOver={(e) => { if (!dragId) return; e.preventDefault(); if (over?.stage !== s.key || over.beforeId !== null) { if (!(e.target as HTMLElement).closest("[data-card]")) setOver({ stage: s.key, beforeId: null }); } }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }}
              onDrop={(e) => { e.preventDefault(); if (dragId && over) move(dragId, over.stage, over.beforeId); setDragId(null); setOver(null); }}>
              <header className="flex items-baseline justify-between gap-2 px-3.5 pb-2 pt-3">
                <h2 className="text-[13px] font-semibold">{s.label} <span className="ml-1 font-normal text-muted">{list.length}</span></h2>
                {total > 0 && <span className="text-[11px] text-muted">{formatCents(total)}</span>}
              </header>
              <ol className="flex min-h-24 flex-1 flex-col gap-2 px-2 pb-3">
                {list.map((c) => (
                  <li key={c.id} data-card draggable
                    onDragStart={(e) => { setDragId(c.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", c.id); }}
                    onDragEnd={() => { setDragId(null); setOver(null); }}
                    onDragOver={(e) => { if (!dragId || dragId === c.id) return; e.preventDefault(); e.stopPropagation(); if (over?.beforeId !== c.id) setOver({ stage: s.key, beforeId: c.id }); }}
                    onDrop={(e) => { e.preventDefault(); e.stopPropagation(); if (dragId && dragId !== c.id) move(dragId, s.key, c.id); setDragId(null); setOver(null); }}
                    className={`group relative rounded-xl border bg-card p-3 shadow-sm transition ${dragId === c.id ? "opacity-40" : ""} ${over?.beforeId === c.id ? "border-t-2 border-t-gold border-x-line border-b-line" : "border-line hover:border-gold/40"}`}>
                    <div className="flex items-start gap-2">
                      <GripVertical className="mt-0.5 hidden size-4 shrink-0 cursor-grab text-subtle md:block" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <Link href={`/mentor/pipeline/${c.id}`} className="block truncate text-sm font-semibold hover:text-gold">{c.fullName}</Link>
                        {(c.occupation || c.referralSource) && <p className="mt-0.5 truncate text-xs text-muted">{c.occupation ?? c.referralSource}</p>}
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                          {c.estimatedValueCents ? <span className="text-fg/80">{formatCents(c.estimatedValueCents)}</span> : null}
                          {c.nextFollowUpOn && (
                            <span className={`inline-flex items-center gap-1 ${c.followUpDue ? "font-medium text-warning" : ""}`}>
                              <CalendarClock className="size-3" aria-hidden />{c.followUpDue ? "Follow up " : ""}{formatDateKey(c.nextFollowUpOn, { month: "short", day: "numeric" })}
                            </span>
                          )}
                          {c.lastActivity && <span>{ACTIVITY_LABELS[c.lastActivity.kind]} {relative(c.lastActivity.occurredAt)}</span>}
                        </div>
                      </div>
                    </div>
                    <label className="mt-2.5 block">
                      <span className="sr-only">Move {c.fullName} to</span>
                      <NativeSelect value={c.stage} onChange={(e) => move(c.id, e.target.value as LeadStage, null)} className="h-8 w-full text-xs">
                        {LEAD_STAGES.map((o) => <option key={o.key} value={o.key}>{o.key === c.stage ? o.label : `Move to: ${o.label}`}</option>)}
                      </NativeSelect>
                    </label>
                  </li>
                ))}
                {list.length === 0 && <li className="rounded-xl border border-dashed border-line px-3 py-5 text-center text-xs text-subtle">Drop a lead here</li>}
              </ol>
            </section>
          );
        })}
      </div>
    </div>
  );
}
