"use client";
import { Check, ExternalLink } from "lucide-react";
import { useOptimistic } from "react";
import { useAction } from "@/components/shared/use-action";
import { WEEK_ITEM_KINDS, type ProgramWeek } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { toggleWeekItem } from "@/server/program-actions";

/** The client's view of one week: lessons to read, links to open, and assignments/action items to check off. */
export function ClientWeekItems({ clientId, week, doneIds }: { clientId: string; week: ProgramWeek; doneIds: string[] }) {
  const { run } = useAction();
  const [done, setDone] = useOptimistic(new Set(doneIds), (s, { id, on }: { id: string; on: boolean }) => {
    const n = new Set(s);
    if (on) n.add(id);
    else n.delete(id);
    return n;
  });
  const items = week.content ?? [];
  if (items.length === 0) return <p className="text-sm text-muted">Your mentor will add this week&apos;s items.</p>;
  return (
    <ul className="space-y-2">
      {items.map((i) => {
        const checkable = i.kind === "assignment" || i.kind === "action_item";
        const isDone = done.has(i.id);
        return (
          <li key={i.id} className="flex gap-3 rounded-xl border border-line bg-surface p-3">
            {checkable ? (
              <button type="button" role="checkbox" aria-checked={isDone} aria-label={`${i.title}: ${isDone ? "done" : "not done"}`}
                onClick={() => run(async () => { setDone({ id: i.id, on: !isDone }); return toggleWeekItem({ clientId, itemId: i.id, done: !isDone }); })}
                className={cn("mt-0.5 grid size-6 shrink-0 cursor-pointer place-items-center rounded-md border transition-colors", isDone ? "border-gold bg-gold text-[#0d0d0d]" : "border-line-strong hover:border-gold/60")}>
                {isDone && <Check className="size-3.5" />}
              </button>
            ) : <span className="mt-2 size-1.5 shrink-0 rounded-full bg-gold/60" aria-hidden />}
            <div className="min-w-0">
              <p className="text-[0.6rem] uppercase tracking-[0.14em] text-gold">{WEEK_ITEM_KINDS[i.kind]}</p>
              <p className={cn("text-sm", isDone && "text-muted line-through decoration-line-strong")}>{i.title}</p>
              {i.description && <p className="mt-0.5 text-xs leading-relaxed text-muted">{i.description}</p>}
              {i.url && <a href={i.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-gold hover:underline">Open <ExternalLink className="size-3" /></a>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
