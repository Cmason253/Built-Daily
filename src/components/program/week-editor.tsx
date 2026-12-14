"use client";
import { ArrowDown, ArrowUp, Lock, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";
import { WEEK_ITEM_KINDS, type ProgramWeek, type WeekItem, type WeekItemKind } from "@/lib/domain/types";
import { resetClientWeek, saveClientWeek, saveTemplateWeek } from "@/server/program-actions";

type Draft = Omit<WeekItem, "description" | "url"> & { description: string; url: string };
const toDraft = (i: WeekItem): Draft => ({ ...i, description: i.description ?? "", url: i.url ?? "" });

/**
 * Edits one program week. mode "template" edits the master program (new enrollments);
 * mode "client" edits one client's own copy and adds private mentor notes.
 */
export function WeekEditor({ week, mode, clientId, onDone }: { week: ProgramWeek; mode: "template" | "client"; clientId?: string; onDone?: () => void }) {
  const { pending, run } = useAction();
  const [title, setTitle] = useState(week.title);
  const [focus, setFocus] = useState(week.focusAreas.join("\n"));
  const [items, setItems] = useState<Draft[]>((week.content ?? []).map(toDraft));
  const [notes, setNotes] = useState(week.mentorNotes ?? "");
  const n = week.weekNumber;

  const update = (idx: number, patch: Partial<Draft>) => setItems(items.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  const move = (idx: number, by: -1 | 1) => {
    const next = [...items];
    const [x] = next.splice(idx, 1);
    next.splice(idx + by, 0, x!);
    setItems(next);
  };

  function save() {
    const payload = {
      weekNumber: n,
      title,
      focusAreas: focus.split(/\n|,/).map((s) => s.trim()).filter(Boolean),
      content: items.map((i) => ({ id: i.id, kind: i.kind, title: i.title, description: i.description || null, url: i.url || null })),
    };
    run(() => (mode === "template" ? saveTemplateWeek(payload) : saveClientWeek({ ...payload, clientId: clientId!, mentorNotes: notes || null })), { onSuccess: onDone });
  }

  return (
    <form action={save} className="space-y-5">
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-1.5">
          <Label htmlFor={`title-${n}`}>Week title</Label>
          <Input id={`title-${n}`} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`focus-${n}`}>Focus areas</Label>
          <Textarea id={`focus-${n}`} value={focus} onChange={(e) => setFocus(e.target.value)} rows={3} placeholder="One per line" />
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-xs uppercase tracking-[0.14em] text-gold">Lessons, assignments & action items</p>
          <span className="text-xs text-muted">{items.length}/20</span>
        </div>
        {items.length === 0 && <p className="text-sm text-muted">Nothing yet for this week.</p>}
        {items.map((it, idx) => (
          <fieldset key={it.id || `new-${idx}`} className="space-y-3 rounded-xl border border-line bg-surface p-3" aria-label={`Item ${idx + 1}`}>
            <div className="flex flex-wrap items-center gap-2">
              <NativeSelect aria-label="Item type" value={it.kind} onChange={(e) => update(idx, { kind: e.target.value as WeekItemKind })} className="w-40">
                {Object.entries(WEEK_ITEM_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </NativeSelect>
              <Input aria-label="Item title" value={it.title} onChange={(e) => update(idx, { title: e.target.value })} maxLength={200} placeholder="Title" className="min-w-0 flex-1" required />
              <div className="flex gap-1">
                <Button type="button" size="sm" variant="ghost" aria-label="Move up" disabled={idx === 0} onClick={() => move(idx, -1)}><ArrowUp /></Button>
                <Button type="button" size="sm" variant="ghost" aria-label="Move down" disabled={idx === items.length - 1} onClick={() => move(idx, 1)}><ArrowDown /></Button>
                <Button type="button" size="sm" variant="ghost" aria-label="Remove item" onClick={() => setItems(items.filter((_, i) => i !== idx))}><Trash2 /></Button>
              </div>
            </div>
            <Textarea aria-label="Item details" value={it.description} onChange={(e) => update(idx, { description: e.target.value })} rows={2} maxLength={2000} placeholder="Details the client will see" />
            <Input aria-label="Item link" value={it.url} onChange={(e) => update(idx, { url: e.target.value })} maxLength={500} placeholder="Optional link (https://…) for a video or document" inputMode="url" />
          </fieldset>
        ))}
        <Button type="button" size="sm" variant="secondary" disabled={items.length >= 20}
          onClick={() => setItems([...items, { id: "", kind: "action_item", title: "", description: "", url: "" }])}>
          <Plus /> Add item
        </Button>
      </div>

      {mode === "client" && (
        <div className="space-y-1.5">
          <Label htmlFor={`notes-${n}`} className="flex items-center gap-1.5"><Lock className="size-3" /> Private mentor notes</Label>
          <Textarea id={`notes-${n}`} value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={4000} placeholder="Only coaches see this." />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : `Save week ${n}`}</Button>
        {mode === "client" && week.customized && clientId && (
          <Button type="button" variant="ghost" disabled={pending} onClick={() => run(() => resetClientWeek({ clientId, weekNumber: n }), { onSuccess: onDone })}>
            <RotateCcw /> Reset to template
          </Button>
        )}
        <span className="text-xs text-muted">{mode === "template" ? "Applies to new enrollments. Current clients keep their own copy." : "Only this client's program changes."}</span>
      </div>
    </form>
  );
}
