"use client";
import { useState } from "react";
import { Input, Label } from "@/components/ui/input";

/** Projects weekly coaching hours for a client count, from hours actually logged per client. */
export function WorkloadCalculator({ perClientHoursPerWeek, activeClients }: { perClientHoursPerWeek: number | null; activeClients: number }) {
  const [clients, setClients] = useState(Math.max(activeClients, 1) * 2);
  // Until real sessions are logged, assume one 45-minute call per client per week plus 15 minutes of follow-up.
  const rate = perClientHoursPerWeek ?? 1;
  const hours = clients * rate;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="wl-clients">Active clients</Label>
          <Input id="wl-clients" type="number" inputMode="numeric" min={1} max={200} value={clients}
            onChange={(e) => setClients(Math.max(1, Math.min(200, Number(e.target.value) || 1)))} className="w-24" />
        </div>
        <p className="pb-2 text-sm">≈ <strong className="display tabular text-lg" data-testid="workload-hours">{hours.toFixed(1)}</strong> coaching hours a week</p>
      </div>
      <p className="text-xs text-muted">
        {perClientHoursPerWeek === null
          ? "No sessions logged in the last 4 weeks, so this assumes 1 hour per client per week (45-minute call + follow-up)."
          : `Based on ${rate.toFixed(2)} logged hours per client per week over the last 4 weeks.`}
      </p>
    </div>
  );
}
