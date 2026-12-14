import { CheckCircle2, Circle, ExternalLink } from "lucide-react";
import { WEEK_ITEM_KINDS, type ProgramWeek, type WeekItemCompletion } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

/** Read-only week content (mentor read-only views and summaries). */
export function WeekItemsList({ week, completions }: { week: ProgramWeek; completions?: WeekItemCompletion[] }) {
  const items = week.content ?? [];
  if (items.length === 0) return <p className="text-sm text-muted">No items this week.</p>;
  const done = new Set((completions ?? []).map((c) => c.itemId));
  return (
    <ul className="space-y-2">
      {items.map((i) => {
        const checkable = i.kind === "assignment" || i.kind === "action_item";
        return (
          <li key={i.id} className="flex gap-3 text-sm">
            {completions && checkable ? (
              done.has(i.id) ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-label="Done" /> : <Circle className="mt-0.5 size-4 shrink-0 text-subtle" aria-label="Not done" />
            ) : <span className="mt-2 size-1.5 shrink-0 rounded-full bg-gold/60" aria-hidden />}
            <div className="min-w-0">
              <p className={cn(completions && done.has(i.id) && "text-muted")}>
                <span className="mr-2 text-[0.6rem] uppercase tracking-[0.14em] text-gold">{WEEK_ITEM_KINDS[i.kind]}</span>{i.title}
              </p>
              {i.description && <p className="mt-0.5 text-xs text-muted">{i.description}</p>}
              {i.url && <a href={i.url} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-xs text-gold hover:underline">Open link <ExternalLink className="size-3" /></a>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function itemProgress(week: ProgramWeek, completions: WeekItemCompletion[]) {
  const checkable = (week.content ?? []).filter((i) => i.kind === "assignment" || i.kind === "action_item");
  const done = checkable.filter((i) => completions.some((c) => c.itemId === i.id)).length;
  return { done, total: checkable.length };
}
