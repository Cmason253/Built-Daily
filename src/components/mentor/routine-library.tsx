"use client";

import { CalendarRange, Copy, Pencil, Plus, Send, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";
import { formatHhmm } from "@/lib/domain/routine";
import { DAY_SHORT, describeItemDays, TEMPLATE_KIND_LABELS, WEEK_ORDER, type RoutineTemplate, type TemplateItem, type TemplateKind } from "@/lib/domain/routine-builder";
import { PILLAR_LABELS, type Pillar } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { applyTemplateToClients, deleteRoutineTemplate, duplicateRoutineTemplate, saveRoutineTemplate } from "@/server/routine-actions";

export interface RoutineClientRow {
  id: string;
  name: string;
  initials: string;
  avatarUrl: string | null;
  completion7d: number | null;
  missed7d: number;
  todayCompleted: number;
  todayScheduled: number;
  hasDraft: boolean;
}

export function RoutineLibrary({ clients, templates, viewerId, isAdmin }: { clients: RoutineClientRow[]; templates: RoutineTemplate[]; viewerId: string; isAdmin: boolean }) {
  const [applying, setApplying] = useState<RoutineTemplate | null>(null);
  const [editing, setEditing] = useState<RoutineTemplate | "new" | null>(null);
  const [viewing, setViewing] = useState<RoutineTemplate | null>(null);
  const { pending, run } = useAction();
  const canEdit = (t: RoutineTemplate) => isAdmin || (!t.isStarter && t.createdBy === viewerId);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader><div><CardTitle>Clients</CardTitle><CardDescription>Most missed commitments first. Open a client to edit a single day or the whole week.</CardDescription></div></CardHeader>
        <CardContent>
          {clients.length === 0 ? <p className="text-sm text-muted">No active clients yet.</p> : (
            <ul className="divide-y divide-line" data-testid="routine-clients">
              {clients.map((c) => (
                <li key={c.id} className="flex items-center gap-3 py-2.5">
                  <Avatar initials={c.initials} src={c.avatarUrl} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{c.name}</p>
                    <p className="text-[0.7rem] text-muted tabular">
                      {c.completion7d === null ? "No commitments this week" : `${c.completion7d}% · 7 days`}
                      {" · "}<span className={cn(c.missed7d > 0 && "text-warning")}>{c.missed7d} missed</span>
                      {" · "}today {c.todayCompleted}/{c.todayScheduled}
                    </p>
                  </div>
                  {c.hasDraft && <Badge tone="gold">Draft</Badge>}
                  <Button asChild size="sm" variant="outline"><Link href={`/mentor/clients/${c.id}/routine`}><CalendarRange className="size-4" /> <span className="hidden sm:inline">Routine</span></Link></Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <section>
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="display text-xl">Template library</h2>
            <p className="text-sm text-muted">Reusable routines. Apply one to several clients at once — each gets an independent draft to review.</p>
          </div>
          <Button size="sm" variant="primary" onClick={() => setEditing("new")}><Plus className="size-4" /> New template</Button>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="template-library">
          {templates.map((t) => (
            <Card key={t.id} className="flex flex-col">
              <CardContent className="flex flex-1 flex-col pt-5">
                <div className="flex items-start justify-between gap-2">
                  <button type="button" className="cursor-pointer text-left" onClick={() => setViewing(t)}>
                    <p className="font-medium">{t.name}</p>
                    <p className="text-[0.7rem] text-muted">{TEMPLATE_KIND_LABELS[t.kind]} · {t.items.length} commitments</p>
                  </button>
                  {t.isStarter ? <Badge tone="gold">Starter</Badge> : t.createdBy === viewerId ? <Badge>Yours</Badge> : <Badge>Team</Badge>}
                </div>
                {t.description && <p className="mt-2 text-xs text-muted">{t.description}</p>}
                <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
                  <Button size="sm" variant="primary" onClick={() => setApplying(t)} disabled={!clients.length}><Send className="size-4" /> Apply</Button>
                  <Button size="sm" variant="ghost" onClick={() => run(() => duplicateRoutineTemplate({ id: t.id }))} disabled={pending} aria-label={`Duplicate ${t.name}`}><Copy className="size-4" /></Button>
                  {canEdit(t) && <Button size="sm" variant="ghost" onClick={() => setEditing(t)} aria-label={`Edit ${t.name}`}><Pencil className="size-4" /></Button>}
                  {canEdit(t) && !t.isStarter && (
                    <Button size="sm" variant="ghost" className="text-danger" aria-label={`Delete ${t.name}`} disabled={pending}
                      onClick={() => confirm(`Delete "${t.name}"? Clients already using it keep their routines.`) && run(() => deleteRoutineTemplate({ id: t.id }))}>
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {applying && <ApplyDialog template={applying} clients={clients} onClose={() => setApplying(null)} />}
      {editing && <TemplateEditor template={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent>
          {viewing && (
            <>
              <DialogTitle>{viewing.name}</DialogTitle>
              {viewing.description && <DialogDescription>{viewing.description}</DialogDescription>}
              <ul className="mt-4 divide-y divide-line text-sm">
                {[...viewing.items].sort((a, b) => (a.scheduledTime ?? "99").localeCompare(b.scheduledTime ?? "99")).map((i, n) => (
                  <li key={n} className="flex items-center gap-3 py-1.5">
                    <span className="tabular w-16 shrink-0 text-xs text-muted">{i.scheduledTime ? formatHhmm(i.scheduledTime) : "Anytime"}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate">{i.title}</span><span className="text-[0.7rem] text-muted">{describeItemDays({ daysOfWeek: i.daysOfWeek, oneTimeDate: null })}</span></span>
                    <span className="text-[0.65rem] text-gold/80">{PILLAR_LABELS[i.pillar]}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ApplyDialog({ template, clients, onClose }: { template: RoutineTemplate; clients: RoutineClientRow[]; onClose: () => void }) {
  const [sel, setSel] = useState<string[]>([]);
  const [mode, setMode] = useState<"replace" | "add">("replace");
  const { pending, run } = useAction();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle>Apply “{template.name}”</DialogTitle>
        <DialogDescription>Each client gets their own draft. Nothing changes for them until you review and publish it.</DialogDescription>
        <div className="mt-4 flex justify-between text-xs">
          <span className="text-muted">{sel.length} selected</span>
          <button type="button" className="text-gold" onClick={() => setSel(sel.length === clients.length ? [] : clients.map((c) => c.id))}>{sel.length === clients.length ? "Clear" : "Select all"}</button>
        </div>
        <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto">
          {clients.map((c) => (
            <li key={c.id}>
              <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-line px-3 py-2 text-sm hover:border-line-strong">
                <input type="checkbox" checked={sel.includes(c.id)} onChange={(e) => setSel(e.target.checked ? [...sel, c.id] : sel.filter((x) => x !== c.id))} className="accent-[var(--color-gold)]" />
                <span className="flex-1">{c.name}</span>
                {c.hasDraft && <span className="text-[0.65rem] text-gold">has a draft</span>}
              </label>
            </li>
          ))}
        </ul>
        <NativeSelect className="mt-3" aria-label="How to apply" value={mode} onChange={(e) => setMode(e.target.value as "replace" | "add")}>
          <option value="replace">Replace their current routine</option>
          <option value="add">Add to their current routine</option>
        </NativeSelect>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={pending || !sel.length} onClick={() => run(() => applyTemplateToClients({ templateId: template.id, clientIds: sel, mode }), { onSuccess: onClose })}>Create drafts</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const emptyItem = (): TemplateItem => ({
  title: "", description: null, pillar: "mind", scheduledTime: "07:00", dayBlock: null, daysOfWeek: [1, 2, 3, 4, 5],
  reminder: false, clientCanAdjust: false, completionType: "checkbox", targetValue: null, targetUnit: null, isWorkout: false,
});

function TemplateEditor({ template, onClose }: { template: RoutineTemplate | null; onClose: () => void }) {
  const [name, setName] = useState(template?.name ?? "");
  const [description, setDescription] = useState(template?.description ?? "");
  const [kind, setKind] = useState<TemplateKind>(template?.kind ?? "custom");
  const [items, setItems] = useState<TemplateItem[]>(template ? structuredClone(template.items) : [emptyItem()]);
  const { pending, run } = useAction();
  const upd = (n: number, u: Partial<TemplateItem>) => setItems(items.map((x, i) => (i === n ? { ...x, ...u } : x)));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogTitle>{template ? "Edit template" : "New template"}</DialogTitle>
        <DialogDescription>Clients already using this template keep their own copy; edits here only affect future uses.</DialogDescription>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div><Label htmlFor="t-name">Name</Label><Input id="t-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></div>
          <div>
            <Label htmlFor="t-kind">Type</Label>
            <NativeSelect id="t-kind" value={kind} onChange={(e) => setKind(e.target.value as TemplateKind)}>
              {(Object.keys(TEMPLATE_KIND_LABELS) as TemplateKind[]).map((k) => <option key={k} value={k}>{TEMPLATE_KIND_LABELS[k]}</option>)}
            </NativeSelect>
          </div>
          <div className="sm:col-span-2"><Label htmlFor="t-desc">Description</Label><Textarea id="t-desc" rows={2} maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
        </div>
        <ul className="mt-4 space-y-2">
          {items.map((it, n) => (
            <li key={n} className="rounded-xl border border-line p-2.5" data-testid="template-item">
              <div className="flex flex-wrap items-center gap-2">
                <input type="time" aria-label={`Time ${n + 1}`} value={it.scheduledTime ?? ""} onChange={(e) => upd(n, { scheduledTime: e.target.value || null, reminder: e.target.value ? it.reminder : false })}
                  className="tabular w-[6.5rem] rounded-md border border-line bg-elevated px-2 py-1 text-xs" />
                <Input aria-label={`Title ${n + 1}`} className="h-8 min-w-0 flex-1" value={it.title} maxLength={120} placeholder="Commitment" onChange={(e) => upd(n, { title: e.target.value })} />
                <NativeSelect aria-label={`Pillar ${n + 1}`} className="h-8 w-28" value={it.pillar} onChange={(e) => upd(n, { pillar: e.target.value as Pillar })}>
                  {(["mind", "body", "purpose"] as Pillar[]).map((p) => <option key={p} value={p}>{PILLAR_LABELS[p]}</option>)}
                </NativeSelect>
                <button type="button" aria-label={`Remove ${it.title || "item"}`} className="p-1 text-muted hover:text-danger" onClick={() => setItems(items.filter((_, i) => i !== n))}><Trash2 className="size-4" /></button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {WEEK_ORDER.map((d) => {
                  const on = it.daysOfWeek.includes(d);
                  return <button key={d} type="button" aria-pressed={on} onClick={() => upd(n, { daysOfWeek: on ? it.daysOfWeek.filter((x) => x !== d) : [...it.daysOfWeek, d].sort() })}
                    className={cn("w-10 rounded-full border py-0.5 text-[0.65rem] cursor-pointer", on ? "border-gold bg-gold text-black" : "border-line text-muted")}>{DAY_SHORT[d]}</button>;
                })}
              </div>
            </li>
          ))}
        </ul>
        <Button size="sm" variant="secondary" className="mt-2" onClick={() => setItems([...items, emptyItem()])}><Plus className="size-4" /> Add commitment</Button>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={pending || name.trim().length < 2}
            onClick={() => run(() => saveRoutineTemplate({ id: template?.id ?? null, name, description: description || null, kind, items: items.filter((i) => i.title.trim()) }), { onSuccess: onClose })}>
            Save template
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
