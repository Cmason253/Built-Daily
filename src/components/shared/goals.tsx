"use client";
import { CheckCircle2, Circle, MessageSquareQuote, Pencil, Plus, Target, X } from "lucide-react";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress";
import { formatDateKey, type DateKey } from "@/lib/domain/dates";
import { GOAL_CATEGORIES, PILLAR_LABELS, type BigThreeItem, type Goal } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { addMilestone, postGoalUpdate, removeMilestone, saveBigThree, saveGoal, toggleMilestone } from "@/server/goal-actions";

type Role = "client" | "coach";

export function GoalDialog({ clientId, goal, children }: { clientId: string; goal?: Goal; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useAction();
  function submit(f: FormData) {
    const s = (k: string) => String(f.get(k) ?? "");
    run(
      () => saveGoal({
        clientId, goalId: goal?.id ?? null,
        pillar: s("pillar") as "purpose", category: s("category") as "business",
        title: s("title"), why: s("why"), measurableOutcome: s("measurableOutcome"),
        targetDate: s("targetDate") || null, progressPct: Number(s("progressPct") || 0),
        status: (s("status") || "active") as "active", isPrimary: f.get("isPrimary") === "on",
      }),
      { onSuccess: () => setOpen(false) },
    );
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent side="right" className="overflow-y-auto">
        <DialogTitle>{goal ? "Edit goal" : "New goal"}</DialogTitle>
        <DialogDescription>Make it specific and measurable. Milestones and weekly actions come next.</DialogDescription>
        <form action={submit} className="mt-5 space-y-4">
          <div className="space-y-1.5"><Label htmlFor="g-title">Goal</Label><Input id="g-title" name="title" required minLength={2} maxLength={160} defaultValue={goal?.title} placeholder="e.g. Hire an operations lead by March" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="g-pillar">Pillar</Label>
              <NativeSelect id="g-pillar" name="pillar" defaultValue={goal?.pillar ?? "purpose"}><option value="purpose">Purpose</option><option value="body">Body</option><option value="mind">Mind</option></NativeSelect>
            </div>
            <div className="space-y-1.5"><Label htmlFor="g-cat">Type</Label>
              <NativeSelect id="g-cat" name="category" defaultValue={goal?.category ?? "business"}>
                {Object.entries(GOAL_CATEGORIES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </NativeSelect>
            </div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="g-why">Why it matters</Label><Textarea id="g-why" name="why" rows={2} maxLength={2000} defaultValue={goal?.why ?? ""} /></div>
          <div className="space-y-1.5"><Label htmlFor="g-out">Measurable outcome</Label><Input id="g-out" name="measurableOutcome" maxLength={500} defaultValue={goal?.measurableOutcome ?? ""} placeholder="How we'll know it's done" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="g-date">Target date</Label><Input id="g-date" name="targetDate" type="date" defaultValue={goal?.targetDate ?? ""} /></div>
            <div className="space-y-1.5"><Label htmlFor="g-pct">Progress %</Label><Input id="g-pct" name="progressPct" type="number" min={0} max={100} step={5} defaultValue={goal?.progressPct ?? 0} /></div>
          </div>
          {goal && (
            <div className="space-y-1.5"><Label htmlFor="g-status">Status</Label>
              <NativeSelect id="g-status" name="status" defaultValue={goal.status}><option value="active">Active</option><option value="achieved">Achieved</option><option value="paused">Paused</option><option value="dropped">Dropped</option></NativeSelect>
            </div>
          )}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isPrimary" defaultChecked={goal?.isPrimary} className="size-4 accent-[#c5a76d]" /> Primary goal</label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : goal ? "Save goal" : "Add goal"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function BigThree({ clientId, weekStart, items, role }: { clientId: string; weekStart: DateKey; items: BigThreeItem[]; role: Role }) {
  const { pending, run } = useAction();
  const padded = [0, 1, 2].map((i) => items[i] ?? { text: "", done: false });
  const [draft, setDraft] = useState(padded);
  const [editing, setEditing] = useState(items.length === 0 && role === "client");
  const save = (next: BigThreeItem[], after?: () => void) => run(() => saveBigThree({ clientId, items: next }), { onSuccess: after });

  return (
    <section className="rounded-2xl border border-line bg-card p-5" aria-labelledby="big-three-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Week of {formatDateKey(weekStart, { month: "short", day: "numeric" })}</p>
          <h2 id="big-three-title" className="display mt-1 text-lg">The Big Three</h2>
          <p className="mt-0.5 text-xs text-muted">The three professional priorities that make this week a win.</p>
        </div>
        {!editing && <Button size="sm" variant="ghost" onClick={() => { setDraft(padded); setEditing(true); }}><Pencil /> {items.length ? "Edit" : "Set"}</Button>}
      </div>
      {editing ? (
        <form className="mt-4 space-y-2" onSubmit={(e) => { e.preventDefault(); save(draft, () => setEditing(false)); }}>
          {draft.map((it, i) => (
            <Input key={i} aria-label={`Priority ${i + 1}`} maxLength={200} value={it.text} placeholder={`Priority ${i + 1}`}
              onChange={(e) => setDraft(draft.map((d, j) => (j === i ? { ...d, text: e.target.value } : d)))} />
          ))}
          <div className="flex justify-end gap-2 pt-1">
            {items.length > 0 && <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}>Cancel</Button>}
            <Button type="submit" variant="primary" size="sm" disabled={pending}>{pending ? "Saving…" : "Save Big Three"}</Button>
          </div>
        </form>
      ) : items.length === 0 ? (
        <p className="mt-4 text-sm text-muted">Not set for this week yet.</p>
      ) : (
        <ol className="mt-4 space-y-2">
          {items.map((it, i) => (
            <li key={i}>
              <button type="button" disabled={pending} aria-pressed={it.done} aria-label={`${it.done ? "Reopen" : "Complete"} ${it.text}`}
                onClick={() => save(items.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))}
                className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 text-left text-sm cursor-pointer hover:border-line-strong disabled:opacity-60">
                <span className="display w-4 text-gold">{i + 1}</span>
                <span className={cn("flex-1", it.done && "text-muted line-through")}>{it.text}</span>
                {it.done ? <CheckCircle2 className="size-4 text-success" /> : <Circle className="size-4 text-line-strong" />}
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function MilestoneList({ clientId, goal }: { clientId: string; goal: Goal }) {
  const { pending, run } = useAction();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  return (
    <div className="mt-4">
      <ul className="space-y-1">
        {goal.milestones.map((m) => (
          <li key={m.id} className="group flex items-center gap-1">
            <button type="button" disabled={pending} aria-pressed={!!m.completedAt} aria-label={`${m.completedAt ? "Reopen" : "Complete"} milestone ${m.title}`}
              onClick={() => run(() => toggleMilestone({ clientId, goalId: goal.id, milestoneId: m.id, completed: !m.completedAt }))}
              className="flex flex-1 items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-left text-sm cursor-pointer hover:bg-surface">
              {m.completedAt ? <CheckCircle2 className="size-4 shrink-0 text-gold" /> : <Circle className="size-4 shrink-0 text-line-strong" />}
              <span className={cn("flex-1", m.completedAt && "text-muted line-through")}>{m.title}</span>
              {m.dueDate && !m.completedAt && <span className="text-[0.65rem] text-subtle">{formatDateKey(m.dueDate)}</span>}
            </button>
            <button type="button" disabled={pending} aria-label={`Remove milestone ${m.title}`} onClick={() => run(() => removeMilestone({ clientId, goalId: goal.id, milestoneId: m.id }))}
              className="rounded-md p-1 text-subtle opacity-60 cursor-pointer hover:text-fg hover:opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"><X className="size-3.5" /></button>
          </li>
        ))}
      </ul>
      {adding ? (
        <form className="mt-2 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); run(() => addMilestone({ clientId, goalId: goal.id, title, dueDate: due || null }), { onSuccess: () => { setTitle(""); setDue(""); setAdding(false); } }); }}>
          <Input aria-label="Milestone" autoFocus required minLength={2} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Milestone" className="h-9 min-w-40 flex-1" />
          <Input aria-label="Milestone due date" type="date" value={due} onChange={(e) => setDue(e.target.value)} className="h-9 w-auto" />
          <Button type="submit" size="sm" variant="primary" disabled={pending}>Add</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
        </form>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="mt-1 inline-flex items-center gap-1.5 px-1.5 py-1 text-xs text-muted cursor-pointer hover:text-fg"><Plus className="size-3.5" /> Add milestone</button>
      )}
    </div>
  );
}

function UpdateForm({ clientId, goal, role }: { clientId: string; goal: Goal; role: Role }) {
  const { pending, run } = useAction();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"progress" | "feedback">(role === "coach" ? "feedback" : "progress");
  const [body, setBody] = useState("");
  const [pct, setPct] = useState(goal.progressPct);
  if (!open)
    return (
      <Button size="sm" variant="secondary" className="mt-4" onClick={() => setOpen(true)}>
        {role === "coach" ? <><MessageSquareQuote /> Feedback or update</> : <><Target /> Update progress</>}
      </Button>
    );
  return (
    <form className="mt-4 space-y-3 rounded-xl border border-line bg-surface p-3"
      onSubmit={(e) => { e.preventDefault(); run(() => postGoalUpdate({ clientId, goalId: goal.id, kind, body, progressPct: kind === "progress" ? pct : null }), { onSuccess: () => { setBody(""); setOpen(false); } }); }}>
      {role === "coach" && (
        <div className="flex gap-1 text-xs" role="radiogroup" aria-label="Update type">
          {(["feedback", "progress"] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
              className={cn("rounded-md px-2.5 py-1 cursor-pointer", kind === k ? "bg-elevated text-fg" : "text-muted hover:text-fg")}>{k === "feedback" ? "Mentor feedback" : "Progress update"}</button>
          ))}
        </div>
      )}
      <Textarea aria-label={kind === "feedback" ? "Feedback" : "Progress update"} required maxLength={2000} rows={2} value={body} onChange={(e) => setBody(e.target.value)}
        placeholder={kind === "feedback" ? "What should they keep doing or change?" : "What moved forward?"} />
      {kind === "progress" && (
        <label className="flex items-center gap-3 text-xs text-muted">
          Progress
          <input type="range" min={0} max={100} step={5} value={pct} onChange={(e) => setPct(Number(e.target.value))} className="flex-1 accent-[#c5a76d]" aria-label="Progress percent" />
          <span className="tabular w-9 text-right text-fg">{pct}%</span>
        </label>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
        <Button type="submit" size="sm" variant="primary" disabled={pending}>{pending ? "Saving…" : kind === "feedback" ? "Share feedback" : "Save update"}</Button>
      </div>
    </form>
  );
}

export function GoalCard({ clientId, goal, role, names }: { clientId: string; goal: Goal; role: Role; names: Record<string, string> }) {
  const updates = [...(goal.updates ?? [])].reverse().slice(0, 4);
  return (
    <article className="rounded-2xl border border-line bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow !text-gold">{PILLAR_LABELS[goal.pillar]} · {GOAL_CATEGORIES[goal.category as keyof typeof GOAL_CATEGORIES] ?? goal.category}{goal.isPrimary && " · Primary"}</p>
          <h3 className="display mt-2 text-base">{goal.title}</h3>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {goal.status !== "active" && <Badge tone={goal.status === "achieved" ? "success" : "neutral"}>{goal.status}</Badge>}
          <GoalDialog clientId={clientId} goal={goal}><Button size="icon" variant="ghost" aria-label={`Edit goal ${goal.title}`}><Pencil /></Button></GoalDialog>
        </div>
      </div>
      {goal.why && <p className="mt-1 text-sm text-muted">Why: {goal.why}</p>}
      {goal.measurableOutcome && <p className="mt-1 text-sm text-muted">Outcome: {goal.measurableOutcome}</p>}
      <div className="mt-4 flex items-center gap-3"><ProgressBar value={goal.progressPct} label={`${goal.title} progress`} /><span className="tabular text-xs text-muted">{goal.progressPct}%</span></div>
      {goal.targetDate && <p className="mt-2 text-[0.7rem] text-subtle">Target {formatDateKey(goal.targetDate, { month: "long", day: "numeric", year: "numeric" })}</p>}
      <MilestoneList clientId={clientId} goal={goal} />
      {updates.length > 0 && (
        <ul className="mt-4 space-y-2 border-t border-line pt-4">
          {updates.map((u) => (
            <li key={u.id} className={cn("rounded-xl px-3 py-2 text-sm", u.kind === "feedback" ? "border border-gold/30 bg-gold-soft" : "bg-surface")}>
              <p className="text-[0.65rem] uppercase tracking-[0.14em] text-muted">
                {u.kind === "feedback" ? "Mentor feedback" : "Progress"} · {names[u.authorId ?? ""] ?? "—"} · {formatDateKey(u.createdAt.slice(0, 10) as DateKey)}{u.progressPct !== null && ` · ${u.progressPct}%`}
              </p>
              <p className="mt-1">{u.body}</p>
            </li>
          ))}
        </ul>
      )}
      <UpdateForm clientId={clientId} goal={goal} role={role} />
    </article>
  );
}

export function GoalsBoard({ clientId, goals, role, names }: { clientId: string; goals: Goal[]; role: Role; names: Record<string, string> }) {
  const visible = goals.filter((g) => g.status !== "dropped").sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="display text-lg">Goals</h2>
        <GoalDialog clientId={clientId}><Button size="sm" variant="secondary"><Plus /> New goal</Button></GoalDialog>
      </div>
      {visible.length === 0 && <EmptyState icon={Target} title="No goals yet" description="Set one meaningful goal per pillar to start." />}
      {visible.map((g) => <GoalCard key={g.id} clientId={clientId} goal={g} role={role} names={names} />)}
    </div>
  );
}
