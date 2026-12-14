import { Badge } from "@/components/ui/badge";
import type { ClientStatus, PriorityLevel } from "@/lib/domain/types";
import { CLIENT_STATUSES } from "@/lib/domain/types";

const STATUS_TONE: Record<ClientStatus, "success" | "warning" | "danger" | "neutral" | "gold"> = {
  on_track: "success",
  needs_check_in: "warning",
  priority_follow_up: "danger",
  paused: "neutral",
  graduated: "gold",
};

export function StatusBadge({ status }: { status: ClientStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{CLIENT_STATUSES.find((s) => s.value === status)?.label}</Badge>;
}

const LEVEL_TONE: Record<PriorityLevel, "danger" | "warning" | "neutral"> = { high: "danger", medium: "warning", low: "neutral" };

export function LevelBadge({ level, overridden }: { level: PriorityLevel; overridden?: boolean }) {
  return (
    <Badge tone={LEVEL_TONE[level]} className="uppercase tracking-[0.12em] text-[0.6rem]">
      {level}
      {overridden && <span title="Manually overridden">·M</span>}
    </Badge>
  );
}

/** Color-coded percentage text: no red for "low" — amber at most (no shame mechanics). */
export function PctText({ value, className }: { value: number | null; className?: string }) {
  if (value === null) return <span className={`text-subtle ${className ?? ""}`}>—</span>;
  const tone = value >= 80 ? "text-success" : value >= 60 ? "text-fg" : "text-warning";
  return <span className={`tabular ${tone} ${className ?? ""}`}>{value}%</span>;
}
