import { UserPlus } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { formatDateKey, formatElapsed } from "@/lib/domain/dates";
import type { OnboardingRow } from "@/lib/dal/mentor";

/** New clients still completing onboarding. Hidden when there are none. */
export function OnboardingCard({ rows, now }: { rows: OnboardingRow[]; now: string }) {
  if (rows.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><UserPlus className="size-4 text-gold" /> Onboarding</CardTitle>
        <span className="text-xs text-muted">Not yet in active stats</span>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.clientId} className="rounded-xl border border-line bg-surface px-3 py-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <Link href={`/mentor/clients/${r.clientId}`} className="truncate text-sm hover:text-gold">{r.name}</Link>
                <span className="tabular text-xs text-muted">{r.done}/{r.total} steps</span>
              </div>
              <ProgressBar value={(r.done / r.total) * 100} className="mt-2" label={`${r.name} onboarding progress`} />
              <p className="mt-1.5 text-xs text-muted">
                {r.nextStep ? <>Next: {r.nextStep}</> : "Ready to begin"} · joined {formatElapsed(r.startedAt, new Date(now))} ago
                {r.programStart && <> · starts {formatDateKey(r.programStart)}</>}
              </p>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
