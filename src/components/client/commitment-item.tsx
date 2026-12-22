"use client";
import { Bell, Check, ChevronRight, Dumbbell, Moon, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { DayItem } from "@/lib/domain/accountability";
import { formatHhmm } from "@/lib/domain/routine";
import { PILLAR_LABELS } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { setCommitment } from "@/server/client-actions";
import { AdjustCommitment } from "./adjust-commitment";

/**
 * One commitment on the client's day. `showTime` puts the time inside the card (Pillars view; the
 * Timeline view shows it in its own column). `next` highlights the next thing to do.
 */
/** Today's planned workout, shown on workout commitments so "work out" leads to the actual exercises. */
export interface WorkoutLink { name: string; exercises: number; href: string }

export function CommitmentItem({ item, date, next = false, showTime = false, showPillar = true, as: Tag = "li", workout }: {
  item: DayItem; date: string; next?: boolean; showTime?: boolean; showPillar?: boolean; as?: "li" | "div";
  /** For workout commitments: the planned workout, or null when the plan has nothing today. Omit when there's no plan. */
  workout?: WorkoutLink | null;
}) {
  const { habit, completion, isRestDay } = item;
  const done = completion?.status === "completed";
  const excused = completion?.status === "excused" || completion?.status === "rescheduled";
  const needsValue = habit.completionType === "number" || habit.completionType === "duration";
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(habit.targetValue ?? ""));
  const { pending, run } = useAction();

  const complete = (v?: number) => run(() => setCommitment({ habitId: habit.id, date, action: "complete", value: v ?? null }), { onSuccess: () => setEditing(false) });
  const clear = () => run(() => setCommitment({ habitId: habit.id, date, action: "clear" }));

  return (
    <Tag className={cn("rounded-xl border px-4 py-3 transition-colors", done ? "border-gold/30 bg-gold-soft" : next ? "border-gold/70 bg-card shadow-[0_0_0_1px_rgba(197,167,109,0.35)]" : "border-line bg-card", pending && "opacity-60")}
      data-testid="commitment" data-next={next || undefined} aria-current={next ? "step" : undefined}>
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={pending || isRestDay || excused}
          aria-pressed={done}
          aria-label={done ? `Undo ${habit.title}` : `Complete ${habit.title}`}
          onClick={() => (done ? clear() : needsValue ? setEditing((e) => !e) : complete())}
          className={cn("grid size-7 shrink-0 place-items-center rounded-full border-2 transition-colors cursor-pointer disabled:cursor-default", done ? "border-gold bg-gold text-[#0d0d0d]" : "border-line-strong hover:border-gold")}
        >
          {done && <Check className="size-4" strokeWidth={3} />}
          {isRestDay && <Moon className="size-3.5 text-muted" />}
        </button>
        <div className="min-w-0 flex-1">
          {next && <p className="eyebrow mb-0.5 !text-[0.6rem] !text-gold">Up next</p>}
          <p className={cn("text-sm", done && "text-fg/80")}>{showTime && habit.scheduledTime && <span className="tabular mr-1.5 text-muted">{formatHhmm(habit.scheduledTime)}</span>}{habit.title}</p>
          <p className="text-xs text-muted">
            {isRestDay ? "Rest day — enjoy the recovery" : excused ? "Excused" : done && completion?.valueNumeric !== null && completion?.valueNumeric !== undefined
              ? `${completion.valueNumeric} ${habit.targetUnit ?? ""} logged`
              : habit.targetValue ? `Target ${habit.targetValue} ${habit.targetUnit ?? ""}` : habit.description ?? ""}
          </p>
          {habit.isWorkout && !isRestDay && workout && (
            <Link href={workout.href} data-testid="commitment-workout"
              className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-md border border-gold/30 bg-gold-soft px-2 py-1 text-xs text-gold hover:border-gold/60">
              <Dumbbell className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{workout.name} · {workout.exercises} exercise{workout.exercises === 1 ? "" : "s"}</span>
              <ChevronRight className="size-3.5 shrink-0" aria-hidden />
            </Link>
          )}
          {habit.isWorkout && !isRestDay && workout === null && !done && (
            <p className="mt-1 text-xs text-subtle" data-testid="commitment-no-workout">No exercises assigned today. Your own session counts, or message your mentor.</p>
          )}
          {(showPillar || habit.reminderTime) && (
            <p className="mt-1 flex items-center gap-2 text-[0.7rem]">
              {showPillar && <span className="font-medium tracking-wide text-gold/90">{PILLAR_LABELS[habit.pillar]}</span>}
              {habit.reminderTime && <span className="inline-flex items-center gap-1 text-subtle"><Bell className="size-3" aria-hidden />Reminder {formatHhmm(habit.reminderTime)}</span>}
            </p>
          )}
        </div>
        <AdjustCommitment habit={habit} />
        {done && <button type="button" onClick={clear} disabled={pending} className="rounded-md p-1.5 text-subtle hover:text-fg cursor-pointer" aria-label={`Undo ${habit.title}`}><RotateCcw className="size-3.5" /></button>}
      </div>
      {editing && !done && (
        <form className="mt-3 flex gap-2 pl-10" onSubmit={(e) => { e.preventDefault(); const n = Number(value); if (Number.isFinite(n) && n >= 0) complete(n); }}>
          <Input type="number" inputMode="decimal" min={0} step="any" value={value} onChange={(e) => setValue(e.target.value)} aria-label={`${habit.title} (${habit.targetUnit ?? "value"})`} className="h-9" autoFocus />
          <span className="self-center text-xs text-muted">{habit.targetUnit}</span>
          <Button type="submit" size="sm" variant="primary" disabled={pending}>Log</Button>
        </form>
      )}
    </Tag>
  );
}
