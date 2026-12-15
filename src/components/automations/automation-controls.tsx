"use client";
import { Play } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useAction } from "@/components/shared/use-action";
import type { DeliveryMode } from "@/lib/domain/reminders";
import { cn } from "@/lib/utils";
import { runAutomationsNow, setDeliveryMode, setReminderEmails, updateReminderRule } from "@/server/automation-actions";

const MODES: { key: DeliveryMode; label: string; help: string }[] = [
  { key: "off", label: "Paused", help: "Nothing is sent." },
  { key: "preview", label: "Preview", help: "Client reminders come to your inbox only, labelled with who they're for." },
  { key: "live", label: "Live", help: "Reminders go to clients." },
];

export function DeliveryModePicker({ mode }: { mode: DeliveryMode }) {
  const { pending, run } = useAction();
  const choose = (m: DeliveryMode) => {
    if (m === mode) return;
    if (m === "live" && !window.confirm("Go live? Reminder emails will go to your clients.")) return;
    run(() => setDeliveryMode(m));
  };
  return (
    <div className="space-y-2">
      <div role="radiogroup" aria-label="Delivery mode" className="inline-flex rounded-lg border border-line p-1">
        {MODES.map((m) => (
          <button key={m.key} type="button" role="radio" aria-checked={mode === m.key} disabled={pending} onClick={() => choose(m.key)}
            className={cn("rounded-md px-3 py-1.5 text-sm", mode === m.key ? (m.key === "live" ? "bg-success-soft text-success" : "bg-gold-soft text-gold") : "text-muted hover:text-fg")}>
            {m.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">{MODES.find((m) => m.key === mode)?.help}</p>
    </div>
  );
}

export function RuleToggle({ ruleKey, name, enabled }: { ruleKey: string; name: string; enabled: boolean }) {
  const { pending, run } = useAction();
  return (
    <Checkbox aria-label={`${name} on`} checked={enabled} disabled={pending} onCheckedChange={(v) => run(() => updateReminderRule({ key: ruleKey, enabled: v === true }))} />
  );
}

export function RuleTime({ ruleKey, name, time }: { ruleKey: string; name: string; time: string }) {
  const { pending, run } = useAction();
  const [value, setValue] = useState(time);
  const [synced, setSynced] = useState(time);
  if (synced !== time) {
    setSynced(time);
    setValue(time);
  }
  return (
    <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); run(() => updateReminderRule({ key: ruleKey, time: value })); }}>
      <input type="time" aria-label={`${name} time`} value={value} min="07:00" max="20:59" step={300} onChange={(e) => setValue(e.target.value)}
        className="h-8 rounded-md border border-line bg-surface px-2 text-sm" />
      {value !== time && <Button type="submit" size="sm" disabled={pending}>Save</Button>}
    </form>
  );
}

export function RunNowButton() {
  const { pending, run } = useAction();
  return (
    <Button variant="secondary" disabled={pending} onClick={() => run(() => runAutomationsNow())}><Play />{pending ? "Running…" : "Run now"}</Button>
  );
}

export function ReminderEmailsToggle({ on }: { on: boolean }) {
  const { pending, run } = useAction();
  return (
    <label className="flex items-start gap-3">
      <Checkbox checked={on} disabled={pending} onCheckedChange={(v) => run(() => setReminderEmails(v === true))} aria-label="Reminder emails" className="mt-0.5" />
      <span>
        <span className="block text-sm font-medium">Reminder emails</span>
        <span className="block text-xs text-muted">Morning commitments, evening check-in, session and assessment reminders. Account and payment emails still come.</span>
      </span>
    </label>
  );
}
