"use client";

import {
  closestCenter, DndContext, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Bell, BookmarkPlus, CalendarPlus, ChevronDown, ChevronUp, Copy, Eye, GripVertical, LayoutTemplate, Lock, Plus, Sparkles, Trash2, Unlock,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useAction } from "@/components/shared/use-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";
import { addDays, formatDateKey, type DateKey } from "@/lib/domain/dates";
import { DAY_BLOCKS, formatHhmm } from "@/lib/domain/routine";
import {
  applyTemplate, copyWeekday, DAY_SHORT, describeItemDays, itemBlock, itemsOnWeekday, MAX_EFFECTIVE_DAYS_AHEAD, moveOnWeekday,
  oneTimeItems, planPublish, splitForWeekday, TEMPLATE_KIND_LABELS, validateDraft, WEEK_ORDER,
  type RoutineItem, type RoutineSource, type RoutineTemplate,
} from "@/lib/domain/routine-builder";
import { PILLAR_LABELS, type DayBlock, type Habit, type Pillar } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { discardRoutineDraft, publishRoutine, saveDraftAsTemplate, saveRoutineDraft } from "@/server/routine-actions";
import { generateRoutineDraft } from "@/server/routine-ai-actions";

export interface RoutineBuilderProps {
  clientId: string;
  firstName: string;
  today: DateKey;
  faithEnabled: boolean;
  initial: { items: RoutineItem[]; effectiveFrom: DateKey; source: RoutineSource | "live"; templateName: string | null; hasDraft: boolean; updatedAt: string | null };
  liveHabits: Habit[];
  historyIds: string[];
  templates: RoutineTemplate[];
  ai: { available: boolean; reason: string | null };
}

const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k${Math.random().toString(36).slice(2)}`);
const PILLAR_TONE: Record<Pillar, string> = { mind: "text-sky-300/90", body: "text-emerald-300/90", purpose: "text-gold", faith: "text-violet-300/90" };

function blankItem(weekday: number | null, oneTimeDate: DateKey | null): RoutineItem {
  return {
    key: newKey(), sourceHabitId: null, title: "", description: null, pillar: "mind", scheduledTime: "07:00", dayBlock: null,
    daysOfWeek: weekday === null ? [] : [weekday], oneTimeDate, reminder: false, clientCanAdjust: false,
    completionType: "checkbox", targetValue: null, targetUnit: null, isWorkout: false,
  };
}

export function RoutineBuilder(p: RoutineBuilderProps) {
  const todayWd = new Date(`${p.today}T12:00:00Z`).getUTCDay();
  const [items, setItems] = useState<RoutineItem[]>(p.initial.items);
  const [effectiveFrom, setEffectiveFrom] = useState<DateKey>(p.initial.effectiveFrom);
  const [source, setSource] = useState<RoutineSource | "live">(p.initial.source);
  const [templateName, setTemplateName] = useState<string | null>(p.initial.templateName);
  const [hasDraft, setHasDraft] = useState(p.initial.hasDraft);
  const [view, setView] = useState<number | "once">(todayWd);
  const [editing, setEditing] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | "templates" | "ai" | "copy" | "saveTpl" | "preview" | "publish">(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">(p.initial.hasDraft ? "saved" : "idle");
  const dirty = useRef(false);
  const { pending, run } = useAction();

  // Autosave the draft shortly after each edit.
  useEffect(() => {
    if (!dirty.current) return;
    setSaveState("saving");
    const t = setTimeout(async () => {
      try {
        const res = await saveRoutineDraft({ clientId: p.clientId, items, effectiveFrom, source: source === "live" ? "manual" : source, templateName });
        setSaveState(res.ok ? "saved" : "error");
        if (res.ok) setHasDraft(true);
        else toast.error(res.error);
      } catch {
        setSaveState("error");
      }
    }, 900);
    return () => clearTimeout(t);
  }, [items, effectiveFrom, source, templateName, p.clientId]);

  const change = (next: RoutineItem[] | ((cur: RoutineItem[]) => RoutineItem[]), from?: RoutineSource) => {
    dirty.current = true;
    setItems(next);
    if (from) setSource(from);
    else if (source === "live") setSource("manual");
  };
  const patch = (key: string, upd: Partial<RoutineItem>) => change((cur) => cur.map((i) => (i.key === key ? { ...i, ...upd } : i)));

  const historySet = useMemo(() => new Set(p.historyIds), [p.historyIds]);
  const plan = useMemo(() => planPublish(p.liveHabits, items, effectiveFrom, p.today, historySet), [p.liveHabits, items, effectiveFrom, p.today, historySet]);
  const problems = useMemo(() => validateDraft(items, effectiveFrom, p.today, { faithAllowed: p.faithEnabled }), [items, effectiveFrom, p.today, p.faithEnabled]);
  const changeCount = plan.summary.added.length + plan.summary.changed.length + plan.summary.removed.length;

  const dayItems = view === "once" ? oneTimeItems(items) : itemsOnWeekday(items, view);
  const editingItem = items.find((i) => i.key === editing) ?? null;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = (e: DragEndEvent) => {
    if (view === "once" || !e.over || e.active.id === e.over.id) return;
    const to = dayItems.findIndex((i) => i.key === e.over!.id);
    const before = items;
    const next = moveOnWeekday(items, view, String(e.active.id), to);
    if (next === before) return toast.message("Give the neighbouring commitments times first, then drag between them.");
    change(next);
  };
  const nudge = (key: string, dir: -1 | 1) => {
    if (view === "once") return;
    const at = dayItems.findIndex((i) => i.key === key);
    const next = moveOnWeekday(items, view, key, at + dir);
    if (next !== items) change(next);
  };

  const addItem = () => {
    const it = blankItem(view === "once" ? null : view, view === "once" ? (effectiveFrom > p.today ? effectiveFrom : addDays(p.today, 1)) : null);
    change((cur) => [...cur, it]);
    setEditing(it.key);
  };

  const publish = () =>
    run(() => publishRoutine({ clientId: p.clientId, items, effectiveFrom }), {
      onSuccess: () => { dirty.current = false; setHasDraft(false); setSaveState("idle"); setSource("live"); setDialog(null); },
    });
  const discard = () =>
    run(() => discardRoutineDraft({ clientId: p.clientId }), {
      onSuccess: () => {
        dirty.current = false;
        window.location.reload();
      },
    });

  const sourceBadge =
    source === "ai" ? <Badge tone="warning">AI draft · needs your review</Badge>
      : source === "template" ? <Badge tone="gold">From template{templateName ? `: ${templateName}` : ""}</Badge>
        : hasDraft || source === "manual" ? <Badge tone="gold">Draft</Badge>
          : <Badge tone="success">Matches live routine</Badge>;

  return (
    <div className="space-y-4 pb-32" data-testid="routine-builder">
      <div className="flex flex-wrap items-center gap-2">
        {sourceBadge}
        <span className="text-xs text-muted" aria-live="polite" data-testid="save-state">
          {saveState === "saving" ? "Saving…" : saveState === "saved" ? "Draft saved · not visible to " + p.firstName + " yet" : saveState === "error" ? "Couldn't save — check your connection" : ""}
        </span>
      </div>

      {/* Toolbar */}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Button size="sm" variant="primary" onClick={addItem}><Plus className="size-4" /> Add commitment</Button>
        <Button size="sm" variant="secondary" onClick={() => setDialog("templates")}><LayoutTemplate className="size-4" /> Templates</Button>
        <Button size="sm" variant="secondary" onClick={() => setDialog("ai")}><Sparkles className="size-4" /> AI draft</Button>
        <Button size="sm" variant="secondary" onClick={() => setDialog("copy")} disabled={view === "once"}><Copy className="size-4" /> Copy day</Button>
        <Button size="sm" variant="ghost" onClick={() => setDialog("saveTpl")}><BookmarkPlus className="size-4" /> Save as template</Button>
      </div>

      {/* Day picker */}
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Day of the week">
        {WEEK_ORDER.map((d) => {
          const n = itemsOnWeekday(items, d).length;
          return (
            <button key={d} type="button" role="tab" aria-selected={view === d} onClick={() => setView(d)}
              className={cn("shrink-0 rounded-full border px-3 py-1.5 text-xs cursor-pointer tabular", view === d ? "border-gold bg-gold text-black" : "border-line text-muted hover:border-line-strong")}>
              {DAY_SHORT[d]} <span className="opacity-70">{n}</span>
            </button>
          );
        })}
        <button type="button" role="tab" aria-selected={view === "once"} onClick={() => setView("once")}
          className={cn("shrink-0 rounded-full border px-3 py-1.5 text-xs cursor-pointer", view === "once" ? "border-gold bg-gold text-black" : "border-line text-muted hover:border-line-strong")}>
          One-time <span className="opacity-70">{oneTimeItems(items).length}</span>
        </button>
      </div>

      {/* Schedule */}
      <div className="rounded-2xl border border-line bg-surface p-3 sm:p-4" role="tabpanel" data-testid="routine-day">
        {dayItems.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm text-muted">{view === "once" ? "No one-time commitments." : `Nothing on ${DAY_SHORT[view]} yet.`}</p>
            <Button size="sm" variant="secondary" className="mt-3" onClick={addItem}><Plus className="size-4" /> Add one</Button>
          </div>
        ) : view === "once" ? (
          <ul className="divide-y divide-line">
            {dayItems.map((i) => (
              <li key={i.key} className="flex items-center gap-3 py-2">
                <span className="tabular w-24 shrink-0 text-xs text-muted">{formatDateKey(i.oneTimeDate!, { weekday: "short", month: "short", day: "numeric" })}</span>
                <ItemSummary item={i} onOpen={() => setEditing(i.key)} />
              </li>
            ))}
          </ul>
        ) : (
          <DndContext id="routine-dnd" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={dayItems.map((i) => i.key)} strategy={verticalListSortingStrategy}>
              <div className="space-y-4">
                {[...DAY_BLOCKS.map((b) => ({ key: b.key as DayBlock | null, label: b.label })), { key: null, label: "Anytime" }].map((sec) => {
                  const list = dayItems.filter((i) => itemBlock(i) === sec.key);
                  if (!list.length) return null;
                  return (
                    <section key={sec.label} aria-label={sec.label}>
                      <p className="eyebrow !text-gold">{sec.label}</p>
                      <ul className="mt-1.5 space-y-1.5">
                        {list.map((i) => {
                          const idx = dayItems.findIndex((x) => x.key === i.key);
                          return (
                            <SortableRow key={i.key} item={i} first={idx === 0} last={idx === dayItems.length - 1}
                              onOpen={() => setEditing(i.key)} onTime={(t) => patch(i.key, { scheduledTime: t || null, reminder: t ? i.reminder : false })}
                              onUp={() => nudge(i.key, -1)} onDown={() => nudge(i.key, 1)} />
                          );
                        })}
                      </ul>
                    </section>
                  );
                })}
              </div>
            </SortableContext>
          </DndContext>
        )}
        {view !== "once" && dayItems.length > 1 && <p className="mt-3 text-[0.7rem] text-muted">Drag ⋮⋮ or use the arrows to reorder — the time adjusts to fit. Moving a commitment changes it on every day it runs; use “Edit only {DAY_SHORT[view]}” to change one day.</p>}
      </div>

      {/* Publish bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur pb-[calc(env(safe-area-inset-bottom)+0.75rem)] lg:left-60">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-muted">
            Takes effect
            <input type="date" aria-label="Takes effect" value={effectiveFrom} min={p.today} max={addDays(p.today, MAX_EFFECTIVE_DAYS_AHEAD)}
              onChange={(e) => { if (e.target.value) { dirty.current = true; setEffectiveFrom(e.target.value); } }}
              className="rounded-lg border border-line bg-elevated px-2 py-1 text-fg" />
          </label>
          <span className="text-xs text-muted" data-testid="change-count">{changeCount ? `${changeCount} change${changeCount === 1 ? "" : "s"}` : "No changes"}</span>
          <div className="ml-auto flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setDialog("preview")}><Eye className="size-4" /> Preview</Button>
            {hasDraft && <Button size="sm" variant="ghost" onClick={discard} disabled={pending}>Discard</Button>}
            <Button size="sm" variant="primary" onClick={() => setDialog("publish")} disabled={pending || changeCount === 0}>Review & publish</Button>
          </div>
        </div>
      </div>

      {/* Item editor */}
      <Dialog open={!!editingItem} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          {editingItem && (
            <ItemEditor item={editingItem} view={view} faithEnabled={p.faithEnabled} today={p.today}
              onChange={(u) => patch(editingItem.key, u)}
              onSplit={() => { if (view === "once") return; const r = splitForWeekday(items, editingItem.key, view, newKey); change(r.items); setEditing(r.key); toast.success(`Now editing ${DAY_SHORT[view]} only`); }}
              onDelete={() => { const k = editingItem.key; const prev = items; change((cur) => cur.filter((i) => i.key !== k)); setEditing(null); toast.success("Removed from the draft", { action: { label: "Undo", onClick: () => change(prev) } }); }}
              onDone={() => setEditing(null)} />
          )}
        </DialogContent>
      </Dialog>

      <TemplatesDialog open={dialog === "templates"} onClose={() => setDialog(null)} templates={p.templates}
        onApply={(t, mode) => { change(applyTemplate(items, t, mode, newKey), "template"); setTemplateName(t.name); setDialog(null); toast.success(`${t.name} ${mode === "replace" ? "loaded" : "added"} · review, then publish`); }} />

      <AiDialog open={dialog === "ai"} onClose={() => setDialog(null)} ai={p.ai} firstName={p.firstName} clientId={p.clientId}
        onDraft={(next) => { change(next, "ai"); setTemplateName(null); setDialog(null); }} />

      {view !== "once" && <CopyDayDialog open={dialog === "copy"} onClose={() => setDialog(null)} from={view}
        onCopy={(to) => { change(copyWeekday(items, view, to)); setDialog(null); toast.success(`${DAY_SHORT[view]} copied to ${to.map((d) => DAY_SHORT[d]).join(", ")}`); }} />}

      <SaveTemplateDialog open={dialog === "saveTpl"} onClose={() => setDialog(null)} clientId={p.clientId} items={items} />

      <Dialog open={dialog === "preview"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogTitle>{p.firstName}&apos;s dashboard</DialogTitle>
          <DialogDescription>What {p.firstName} will see once this is published.</DialogDescription>
          <ClientPreview items={items} firstName={p.firstName} startDate={effectiveFrom > p.today ? effectiveFrom : p.today} />
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "publish"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogTitle>Publish {p.firstName}&apos;s routine</DialogTitle>
          <DialogDescription>
            Takes effect {effectiveFrom === p.today ? "today" : formatDateKey(effectiveFrom, { weekday: "long", month: "short", day: "numeric" })}. Past days and completion history stay exactly as they are.
          </DialogDescription>
          <div className="mt-4 space-y-3 text-sm" data-testid="publish-summary">
            <SummaryList label="Added" tone="text-success" names={plan.summary.added} />
            <SummaryList label="Changed" tone="text-gold" names={plan.summary.changed} />
            <SummaryList label="Ending" tone="text-danger" names={plan.summary.removed} />
            {plan.summary.unchanged > 0 && <p className="text-xs text-muted">{plan.summary.unchanged} unchanged</p>}
            {source === "ai" && <p className="rounded-lg border border-warning/30 bg-warning-soft p-2 text-xs text-warning">This routine was drafted by AI. Check every time and instruction before publishing.</p>}
            {problems.length > 0 && (
              <ul className="rounded-lg border border-danger/30 bg-danger-soft p-2 text-xs text-danger">{problems.map((x) => <li key={x}>{x}</li>)}</ul>
            )}
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDialog(null)}>Keep editing</Button>
            <Button variant="primary" onClick={publish} disabled={pending || problems.length > 0}>{pending ? "Publishing…" : "Publish"}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SummaryList({ label, tone, names }: { label: string; tone: string; names: string[] }) {
  if (!names.length) return null;
  return (
    <div>
      <p className={cn("eyebrow", tone)}>{label} · {names.length}</p>
      <p className="mt-0.5 text-sm">{names.join(", ")}</p>
    </div>
  );
}

function ItemSummary({ item, onOpen }: { item: RoutineItem; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left" aria-label={`Edit ${item.title || "untitled commitment"}`}>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm">{item.title || <span className="text-danger">Untitled</span>}</span>
        <span className="block truncate text-[0.7rem] text-muted"><span className={cn("sm:hidden", PILLAR_TONE[item.pillar])}>{PILLAR_LABELS[item.pillar]} · </span>{describeItemDays(item)}{item.description ? ` · ${item.description}` : ""}</span>
      </span>
      {item.reminder && <Bell className="size-3.5 shrink-0 text-gold" aria-label="Reminder on" />}
      {item.clientCanAdjust ? <Unlock className="hidden size-3.5 shrink-0 text-muted sm:block" aria-label="Client can adjust" /> : <Lock className="hidden size-3.5 shrink-0 text-muted/50 sm:block" aria-label="Locked" />}
      <span className={cn("hidden shrink-0 text-[0.65rem] sm:inline", PILLAR_TONE[item.pillar])}>{PILLAR_LABELS[item.pillar]}</span>
    </button>
  );
}

function SortableRow({ item, first, last, onOpen, onTime, onUp, onDown }: { item: RoutineItem; first: boolean; last: boolean; onOpen: () => void; onTime: (t: string) => void; onUp: () => void; onDown: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.key });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} data-testid="routine-row"
      className={cn("flex items-center gap-1 rounded-xl border border-line bg-elevated px-1.5 py-1.5 sm:gap-2", isDragging && "z-10 border-gold shadow-lg")}>
      <button type="button" className="cursor-grab touch-none p-0.5 text-muted active:cursor-grabbing" aria-label={`Drag ${item.title}`} {...attributes} {...listeners}>
        <GripVertical className="size-4" />
      </button>
      <input type="time" value={item.scheduledTime ?? ""} onChange={(e) => onTime(e.target.value)} aria-label={`Time for ${item.title}`}
        className="tabular w-[6.6rem] shrink-0 rounded-md border border-transparent bg-transparent px-1 py-0.5 text-xs text-muted hover:border-line focus:border-gold focus:text-fg [&::-webkit-calendar-picker-indicator]:hidden" />
      <ItemSummary item={item} onOpen={onOpen} />
      <div className="flex shrink-0 flex-col">
        <button type="button" onClick={onUp} disabled={first} className="p-0.5 text-muted disabled:opacity-25 hover:text-fg" aria-label={`Move ${item.title} earlier`}><ChevronUp className="size-3.5" /></button>
        <button type="button" onClick={onDown} disabled={last} className="p-0.5 text-muted disabled:opacity-25 hover:text-fg" aria-label={`Move ${item.title} later`}><ChevronDown className="size-3.5" /></button>
      </div>
    </li>
  );
}

function ItemEditor({ item, view, faithEnabled, today, onChange, onSplit, onDelete, onDone }: {
  item: RoutineItem; view: number | "once"; faithEnabled: boolean; today: DateKey;
  onChange: (u: Partial<RoutineItem>) => void; onSplit: () => void; onDelete: () => void; onDone: () => void;
}) {
  const once = !!item.oneTimeDate;
  const pillars: Pillar[] = faithEnabled || item.pillar === "faith" ? ["mind", "body", "purpose", "faith"] : ["mind", "body", "purpose"];
  return (
    <div data-testid="item-editor">
      <DialogTitle>{item.title || "New commitment"}</DialogTitle>
      <DialogDescription>Changes go into the draft. Nothing reaches the client until you publish.</DialogDescription>
      <div className="mt-4 space-y-4">
        <div>
          <Label htmlFor="ri-title">Title</Label>
          <Input id="ri-title" value={item.title} maxLength={120} autoFocus={!item.title} onChange={(e) => onChange({ title: e.target.value })} placeholder="e.g. Morning walk" />
        </div>
        <div>
          <Label htmlFor="ri-desc">Instructions (optional)</Label>
          <Textarea id="ri-desc" rows={2} maxLength={500} value={item.description ?? ""} onChange={(e) => onChange({ description: e.target.value || null })} placeholder="What does done look like?" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="ri-pillar">Pillar</Label>
            <NativeSelect id="ri-pillar" value={item.pillar} onChange={(e) => onChange({ pillar: e.target.value as Pillar, isWorkout: e.target.value === "body" && item.isWorkout })}>
              {pillars.map((x) => <option key={x} value={x}>{PILLAR_LABELS[x]}</option>)}
            </NativeSelect>
          </div>
          <div>
            <Label htmlFor="ri-time">Time</Label>
            <Input id="ri-time" type="time" value={item.scheduledTime ?? ""} onChange={(e) => onChange({ scheduledTime: e.target.value || null, reminder: e.target.value ? item.reminder : false })} />
          </div>
        </div>
        <div>
          <Label htmlFor="ri-block">Section</Label>
          <NativeSelect id="ri-block" value={item.dayBlock ?? ""} onChange={(e) => onChange({ dayBlock: (e.target.value || null) as DayBlock | null })}>
            <option value="">Automatic (from the time)</option>
            {DAY_BLOCKS.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
          </NativeSelect>
        </div>
        <fieldset>
          <legend className="text-xs font-medium text-muted">When</legend>
          <div className="mt-1.5 flex gap-2">
            <button type="button" onClick={() => onChange({ oneTimeDate: null, daysOfWeek: item.daysOfWeek.length ? item.daysOfWeek : [view === "once" ? 1 : view] })}
              className={cn("rounded-full border px-3 py-1 text-xs cursor-pointer", !once ? "border-gold bg-gold-soft text-gold" : "border-line text-muted")}>Repeats weekly</button>
            <button type="button" onClick={() => onChange({ oneTimeDate: item.oneTimeDate ?? addDays(today, 1), daysOfWeek: [] })}
              className={cn("rounded-full border px-3 py-1 text-xs cursor-pointer", once ? "border-gold bg-gold-soft text-gold" : "border-line text-muted")}>One time</button>
          </div>
          {once ? (
            <Input className="mt-2" type="date" aria-label="Date" min={today} value={item.oneTimeDate ?? ""} onChange={(e) => e.target.value && onChange({ oneTimeDate: e.target.value })} />
          ) : (
            <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Days">
              {WEEK_ORDER.map((d) => {
                const on = item.daysOfWeek.includes(d);
                return (
                  <button key={d} type="button" aria-pressed={on} onClick={() => onChange({ daysOfWeek: on ? item.daysOfWeek.filter((x) => x !== d) : [...item.daysOfWeek, d].sort() })}
                    className={cn("w-11 rounded-full border py-1 text-xs cursor-pointer", on ? "border-gold bg-gold text-black" : "border-line text-muted")}>{DAY_SHORT[d]}</button>
                );
              })}
            </div>
          )}
        </fieldset>
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={item.reminder} disabled={!item.scheduledTime} onChange={(e) => onChange({ reminder: e.target.checked })} className="accent-[var(--color-gold)]" />
            Send a reminder at this time {!item.scheduledTime && <span className="text-xs text-muted">(set a time first)</span>}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={item.clientCanAdjust} onChange={(e) => onChange({ clientCanAdjust: e.target.checked })} className="accent-[var(--color-gold)]" />
            Client can adjust the time
          </label>
          {item.pillar === "body" && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={item.isWorkout} onChange={(e) => onChange({ isWorkout: e.target.checked })} className="accent-[var(--color-gold)]" />
              This is a workout (rest days excuse it)
            </label>
          )}
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" className="text-danger" onClick={onDelete}><Trash2 className="size-4" /> Remove</Button>
        {view !== "once" && !once && item.daysOfWeek.length > 1 && item.daysOfWeek.includes(view) && (
          <Button variant="secondary" size="sm" onClick={onSplit}>Edit only {DAY_SHORT[view]}</Button>
        )}
        <Button size="sm" variant="primary" className="ml-auto" onClick={onDone}>Done</Button>
      </div>
    </div>
  );
}

function TemplatesDialog({ open, onClose, templates, onApply }: { open: boolean; onClose: () => void; templates: RoutineTemplate[]; onApply: (t: RoutineTemplate, mode: "replace" | "add") => void }) {
  const [sel, setSel] = useState<string | null>(null);
  const [mode, setMode] = useState<"replace" | "add">("replace");
  const t = templates.find((x) => x.id === sel);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle>Start from a template</DialogTitle>
        <DialogDescription>The template is copied into this draft. Editing it here never changes the template or anyone else&apos;s routine.</DialogDescription>
        <ul className="mt-4 max-h-72 space-y-1.5 overflow-y-auto" role="radiogroup" aria-label="Templates">
          {templates.map((x) => (
            <li key={x.id}>
              <button type="button" role="radio" aria-checked={sel === x.id} onClick={() => setSel(x.id)}
                className={cn("w-full cursor-pointer rounded-xl border p-3 text-left", sel === x.id ? "border-gold bg-gold-soft" : "border-line hover:border-line-strong")}>
                <span className="flex items-center gap-2 text-sm font-medium">{x.name} <span className="text-[0.65rem] font-normal text-muted">{TEMPLATE_KIND_LABELS[x.kind]} · {x.items.length}</span></span>
                {x.description && <span className="mt-0.5 block text-xs text-muted">{x.description}</span>}
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex gap-2 text-xs">
          {(["replace", "add"] as const).map((m) => (
            <label key={m} className={cn("flex flex-1 cursor-pointer items-center gap-2 rounded-lg border p-2", mode === m ? "border-gold text-fg" : "border-line text-muted")}>
              <input type="radio" name="tpl-mode" checked={mode === m} onChange={() => setMode(m)} className="accent-[var(--color-gold)]" />
              {m === "replace" ? "Replace the current routine" : "Add to the current routine"}
            </label>
          ))}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!t} onClick={() => t && onApply(t, mode)}>Use template</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AiDialog({ open, onClose, ai, firstName, clientId, onDraft }: { open: boolean; onClose: () => void; ai: RoutineBuilderProps["ai"]; firstName: string; clientId: string; onDraft: (items: RoutineItem[]) => void }) {
  const [instructions, setInstructions] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const res = await generateRoutineDraft({ clientId, instructions });
      if (res.ok) { onDraft(res.items); toast.success("AI draft ready · review every item before publishing"); }
      else toast.error(res.error);
    } catch {
      toast.error("Connection problem. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle className="flex items-center gap-2"><Sparkles className="size-4 text-gold" /> AI routine draft</DialogTitle>
        <DialogDescription>
          Drafts a full week from {firstName}&apos;s onboarding answers, goals and training availability. It replaces the current draft and stays a draft until you publish.
        </DialogDescription>
        {!ai.available ? (
          <p className="mt-4 rounded-lg border border-line bg-elevated p-3 text-sm text-muted" data-testid="ai-unavailable">{ai.reason}</p>
        ) : (
          <div className="mt-4">
            <Label htmlFor="ai-instr">Your instructions (optional)</Label>
            <Textarea id="ai-instr" rows={4} maxLength={1000} value={instructions} onChange={(e) => setInstructions(e.target.value)}
              placeholder="e.g. Works 7–4 Mon–Fri, kids' practice Tue/Thu at 6. Train before work. Keep weekends light." />
            <p className="mt-1 text-[0.7rem] text-muted">Don&apos;t include anything {firstName} wouldn&apos;t want shared with the AI provider.</p>
          </div>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={go} disabled={!ai.available || busy}>{busy ? "Drafting…" : "Draft routine"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CopyDayDialog({ open, onClose, from, onCopy }: { open: boolean; onClose: () => void; from: number; onCopy: (to: number[]) => void }) {
  const [to, setTo] = useState<number[]>([]);
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { onClose(); setTo([]); } }}>
      <DialogContent>
        <DialogTitle>Copy {DAY_SHORT[from]} to other days</DialogTitle>
        <DialogDescription>The days you pick will match {DAY_SHORT[from]} exactly.</DialogDescription>
        <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Copy to">
          {WEEK_ORDER.filter((d) => d !== from).map((d) => {
            const on = to.includes(d);
            return <button key={d} type="button" aria-pressed={on} onClick={() => setTo(on ? to.filter((x) => x !== d) : [...to, d])}
              className={cn("w-12 rounded-full border py-1.5 text-xs cursor-pointer", on ? "border-gold bg-gold text-black" : "border-line text-muted")}>{DAY_SHORT[d]}</button>;
          })}
        </div>
        <div className="mt-3 flex gap-2 text-xs">
          <button type="button" className="text-gold underline-offset-2 hover:underline" onClick={() => setTo([1, 2, 3, 4, 5].filter((d) => d !== from))}>Weekdays</button>
          <button type="button" className="text-gold underline-offset-2 hover:underline" onClick={() => setTo([0, 1, 2, 3, 4, 5, 6].filter((d) => d !== from))}>Every day</button>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!to.length} onClick={() => { onCopy(to); setTo([]); }}><CalendarPlus className="size-4" /> Copy</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SaveTemplateDialog({ open, onClose, clientId, items }: { open: boolean; onClose: () => void; clientId: string; items: RoutineItem[] }) {
  const [name, setName] = useState("");
  const { pending, run } = useAction();
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle>Save as a template</DialogTitle>
        <DialogDescription>Adds this weekly routine to your library so you can reuse it with other clients. One-time items are left out.</DialogDescription>
        <div className="mt-4">
          <Label htmlFor="tpl-name">Template name</Label>
          <Input id="tpl-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="e.g. Early-shift contractor" />
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={pending || name.trim().length < 2} onClick={() => run(() => saveDraftAsTemplate({ clientId, items, name }), { onSuccess: () => { setName(""); onClose(); } })}>Save template</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** A phone-sized mock of the client's Timeline for any day of the week, built from the draft. */
export function ClientPreview({ items, firstName, startDate }: { items: RoutineItem[]; firstName: string; startDate: DateKey }) {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(startDate, i));
  const [date, setDate] = useState(dates[0]);
  const wd = new Date(`${date}T12:00:00Z`).getUTCDay();
  const list = [...itemsOnWeekday(items, wd), ...items.filter((i) => i.oneTimeDate === date)].sort((a, b) => (a.scheduledTime ?? "99").localeCompare(b.scheduledTime ?? "99"));
  const sections = [...DAY_BLOCKS.map((b) => ({ key: b.key as DayBlock | null, label: b.label })), { key: null, label: "Anytime today" }]
    .map((s) => ({ ...s, items: list.filter((i) => itemBlock(i) === s.key) }));
  return (
    <div className="mt-4">
      <div className="flex gap-1 overflow-x-auto pb-1">
        {dates.map((d) => (
          <button key={d} type="button" onClick={() => setDate(d)} aria-pressed={d === date}
            className={cn("shrink-0 rounded-full border px-2.5 py-1 text-[0.7rem] cursor-pointer", d === date ? "border-gold bg-gold text-black" : "border-line text-muted")}>
            {formatDateKey(d, { weekday: "short", day: "numeric" })}
          </button>
        ))}
      </div>
      <div className="mx-auto mt-3 w-full max-w-[320px] rounded-[2rem] border-4 border-elevated bg-bg p-4 shadow-xl" data-testid="client-preview">
        <p className="eyebrow">{formatDateKey(date, { weekday: "long", month: "long", day: "numeric" })}</p>
        <p className="display mt-1 text-lg">Good morning, {firstName}</p>
        <p className="text-xs text-muted">Own your day. Better is built daily.</p>
        <div className="mt-3 rounded-xl border border-line bg-surface p-3">
          <div className="flex items-baseline justify-between"><span className="eyebrow">Daily execution</span><span className="tabular text-sm">0 / {list.length}</span></div>
          <div className="mt-2 h-1.5 rounded-full bg-elevated"><div className="h-full w-0 rounded-full bg-gold" /></div>
        </div>
        <div className="mt-3 space-y-3">
          {list.length === 0 && <p className="py-6 text-center text-xs text-muted">A free day — nothing scheduled.</p>}
          {sections.filter((s) => s.items.length).map((s) => (
            <div key={s.label}>
              <p className="eyebrow !text-gold">{s.label}</p>
              <ul className="mt-1 space-y-1">
                {s.items.map((i) => (
                  <li key={i.key} className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5">
                    <span className="size-4 shrink-0 rounded-full border border-line-strong" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs">{i.title || "Untitled"}</span>
                      <span className="block text-[0.6rem] text-muted">{i.scheduledTime ? formatHhmm(i.scheduledTime) : "Anytime"} · <span className={PILLAR_TONE[i.pillar]}>{PILLAR_LABELS[i.pillar]}</span></span>
                    </span>
                    {i.reminder && <Bell className="size-3 text-gold" aria-hidden />}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
