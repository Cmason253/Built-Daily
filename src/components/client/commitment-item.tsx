"use client";
import { Check, Moon, RotateCcw } from "lucide-react";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { DayItem } from "@/lib/domain/accountability";
import { cn } from "@/lib/utils";
import { setCommitment } from "@/server/client-actions";

export function CommitmentItem({ item, date }: { item: DayItem; date: string }) {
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
    <li className={cn("rounded-xl border px-4 py-3 transition-colors", done ? "border-gold/30 bg-gold-soft" : "border-line bg-card", pending && "opacity-60")} data-testid="commitment">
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
          <p className={cn("text-sm", done && "text-fg/80")}>{habit.title}</p>
          <p className="text-xs text-muted">
            {isRestDay ? "Rest day — enjoy the recovery" : excused ? "Excused" : done && completion?.valueNumeric !== null && completion?.valueNumeric !== undefined
              ? `${completion.valueNumeric} ${habit.targetUnit ?? ""} logged`
              : habit.targetValue ? `Target ${habit.targetValue} ${habit.targetUnit ?? ""}` : habit.description ?? ""}
          </p>
        </div>
        {done && <button type="button" onClick={clear} disabled={pending} className="rounded-md p-1.5 text-subtle hover:text-fg cursor-pointer" aria-label={`Undo ${habit.title}`}><RotateCcw className="size-3.5" /></button>}
      </div>
      {editing && !done && (
        <form className="mt-3 flex gap-2 pl-10" onSubmit={(e) => { e.preventDefault(); const n = Number(value); if (Number.isFinite(n) && n >= 0) complete(n); }}>
          <Input type="number" inputMode="decimal" min={0} step="any" value={value} onChange={(e) => setValue(e.target.value)} aria-label={`${habit.title} (${habit.targetUnit ?? "value"})`} className="h-9" autoFocus />
          <span className="self-center text-xs text-muted">{habit.targetUnit}</span>
          <Button type="submit" size="sm" variant="primary" disabled={pending}>Log</Button>
        </form>
      )}
    </li>
  );
}
