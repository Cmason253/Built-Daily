"use client";
import {
  AlarmClock, ArrowUpRight, CalendarCheck, Check, ChevronDown, CircleDollarSign, ClipboardCheck, MessageSquare, MoreHorizontal, PartyPopper, Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { LevelBadge } from "@/components/shared/status";
import { useAction } from "@/components/shared/use-action";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { formatElapsed, formatUntil } from "@/lib/domain/dates";
import type { PriorityItem } from "@/lib/domain/priorities";
import type { PriorityLevel } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { completePriority, overridePriorityLevel, reopenPriority, snoozePriority } from "@/server/mentor-actions";
import { MessageComposer } from "./message-composer";

const ACTION_ICON = { message: MessageSquare, session_prep: CalendarCheck, review_checkin: ClipboardCheck, payment: CircleDollarSign, profile: ArrowUpRight } as const;

function PriorityRow({ item, now, firstName }: { item: PriorityItem; now: string; firstName: string }) {
  const { pending, run } = useAction();
  const ref = { key: item.key, clientId: item.clientId };
  const ActionIcon = ACTION_ICON[item.actionKind];
  const timing = item.dueAt ? formatUntil(item.dueAt, new Date(now)) : formatElapsed(item.since, new Date(now));
  return (
    <li className={cn("group grid grid-cols-1 gap-3 border-b border-line px-5 py-4 last:border-0 md:grid-cols-[minmax(0,1fr)_auto] md:items-center", pending && "opacity-50")} data-testid="priority-item" data-trigger={item.trigger}>
      <div className="flex min-w-0 gap-3">
        <Avatar initials={item.clientInitials} src={item.clientAvatarUrl} size="sm" className="mt-0.5" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/mentor/clients/${item.clientId}`} className="text-sm font-medium hover:text-gold">{item.clientName}</Link>
            <LevelBadge level={item.level} overridden={item.overridden} />
            <Badge tone={item.trigger === "commitments_complete" ? "gold" : "neutral"}>
              {item.trigger === "commitments_complete" && <PartyPopper className="size-3" />}
              {item.trigger === "manual" && <Sparkles className="size-3" />}
              {item.label}
            </Badge>
            <span className="text-[0.7rem] text-subtle tabular" title={item.dueAt ? "Starts" : "Outstanding"}>
              <AlarmClock className="mr-1 inline size-3 -translate-y-px" />{timing}
            </span>
          </div>
          <p className="mt-1.5 text-sm text-fg/90">{item.reason}</p>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted"><ActionIcon className="size-3.5 text-gold" />{item.recommendedAction}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 pl-11 md:pl-0">
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => completePriority(ref), { undo: () => reopenPriority(ref) })} aria-label={`Mark complete: ${item.clientName} ${item.label}`}>
          <Check /> Done
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" variant="ghost" disabled={pending} aria-label="Snooze">Snooze <ChevronDown className="!size-3" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Snooze until</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => run(() => snoozePriority({ ...ref, preset: "afternoon" }), { undo: () => reopenPriority(ref) })}>Afternoon review</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => run(() => snoozePriority({ ...ref, preset: "tomorrow" }), { undo: () => reopenPriority(ref) })}>Next morning review</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => run(() => snoozePriority({ ...ref, preset: "next_week" }), { undo: () => reopenPriority(ref) })}>Next week</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <MessageComposer clientId={item.clientId} clientName={item.clientName} firstName={firstName} trigger={item.trigger} priorityKey={item.key}>
          <Button size="icon" variant="ghost" aria-label={`Send message to ${item.clientName}`}><MessageSquare /></Button>
        </MessageComposer>
        <Button asChild size="icon" variant="ghost" aria-label={`Open ${item.clientName}'s profile`}>
          <Link href={`/mentor/clients/${item.clientId}`}><ArrowUpRight /></Link>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" aria-label="Change priority level"><MoreHorizontal /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Override priority</DropdownMenuLabel>
            {(["high", "medium", "low"] as PriorityLevel[]).map((l) => (
              <DropdownMenuItem key={l} onSelect={() => run(() => overridePriorityLevel({ ...ref, level: l }))} className="capitalize">
                {l === item.level && <Check />} {l}
              </DropdownMenuItem>
            ))}
            {item.overridden && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => run(() => overridePriorityLevel({ ...ref, level: null }))}>Reset to automatic</DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}

export function PriorityQueue({ items, now, hidden, firstNames, title = "Today's Priorities" }: { items: PriorityItem[]; now: string; hidden: { completed: number; snoozed: number }; firstNames: Record<string, string>; title?: string }) {
  const [filter, setFilter] = useState<"all" | PriorityLevel>("all");
  const counts = useMemo(() => ({ high: items.filter((i) => i.level === "high").length, medium: items.filter((i) => i.level === "medium").length, low: items.filter((i) => i.level === "low").length }), [items]);
  const shown = filter === "all" ? items : items.filter((i) => i.level === filter);
  return (
    <section className="rounded-[var(--radius-card)] border border-line bg-card" aria-labelledby="priorities-title">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <h2 id="priorities-title" className="display">{title}</h2>
          <p className="mt-0.5 text-xs text-muted">
            {items.length} open · {hidden.completed} done · {hidden.snoozed} snoozed · administrative triggers only, not clinical assessment
          </p>
        </div>
        <div className="flex gap-1" role="group" aria-label="Filter by level">
          {(["all", "high", "medium", "low"] as const).map((f) => (
            <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f}
              className={cn("rounded-full px-3 py-1 text-xs capitalize transition-colors cursor-pointer", filter === f ? "bg-elevated text-fg" : "text-muted hover:text-fg")}>
              {f}{f !== "all" && <span className="ml-1 text-subtle tabular">{counts[f]}</span>}
            </button>
          ))}
        </div>
      </div>
      {shown.length === 0 ? (
        <div className="p-5"><EmptyState icon={Check} title={items.length ? "Nothing at this level" : "All clear"} description={items.length ? "Try another filter." : "Every priority is handled. Use the time for deeper coaching."} /></div>
      ) : (
        <ul>{shown.map((i) => <PriorityRow key={i.key} item={i} now={now} firstName={firstNames[i.clientId] ?? i.clientName.split(" ")[0]!} />)}</ul>
      )}
    </section>
  );
}
