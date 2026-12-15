import type { Metadata } from "next";
import { DeliveryModePicker, RuleTime, RuleToggle, RunNowButton } from "@/components/automations/automation-controls";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/viewer";
import { loadAutomations, reminderName } from "@/lib/dal/automations";

export const metadata: Metadata = { title: "Automations · BUILT DAILY" };

const STATUS: Record<string, { label: string; tone: "neutral" | "gold" | "success" | "warning" | "danger" }> = {
  sent: { label: "Sent", tone: "success" },
  preview: { label: "Preview to you", tone: "gold" },
  queued: { label: "Sending", tone: "neutral" },
  skipped: { label: "Skipped", tone: "warning" },
  failed: { label: "Failed", tone: "danger" },
};

const when = (iso: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Los_Angeles" }).format(new Date(iso));

export default async function AutomationsPage() {
  const viewer = await requireStaff();
  const v = await loadAutomations(viewer);
  const client = v.rules.filter((r) => r.info.audience === "client");
  const mentor = v.rules.filter((r) => r.info.audience === "mentor");

  const ruleRow = (r: (typeof v.rules)[number]) => (
    <li key={r.key} className="flex flex-wrap items-start gap-3 py-3">
      <RuleToggle ruleKey={r.key} name={r.name} enabled={r.enabled} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{r.name}</p>
        <p className="text-xs text-muted">{r.info.description}</p>
      </div>
      {r.info.timed ? <RuleTime ruleKey={r.key} name={r.name} time={r.time} /> : <span className="text-xs text-muted">{r.key === "session_reminder" ? "~24h before" : "At your morning review time"}</span>}
    </li>
  );

  return (
    <div className="space-y-6 animate-fade-up">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Administrator</p>
          <h1 className="display mt-1 text-2xl md:text-3xl">Automations</h1>
          <p className="mt-1 text-sm text-muted">Reminder emails, checked every hour. Each one sends once, in the client&apos;s own time zone, never between 9 PM and 7 AM.</p>
        </div>
        <RunNowButton />
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Delivery</CardTitle>
          <CardDescription>Start in Preview: you get every client reminder first, so you can read exactly what they&apos;ll see.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <DeliveryModePicker mode={v.mode} />
          {!v.emailConfigured && <p className="text-xs text-warning">Email sending isn&apos;t connected yet, so reminders are logged as skipped.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Client reminders</CardTitle><CardDescription>Clients can turn these off in their settings. Paused and graduated clients get none.</CardDescription></CardHeader>
        <CardContent><ul className="divide-y divide-line">{client.map(ruleRow)}</ul></CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>For you</CardTitle><CardDescription>Working days only. Saturdays and your unavailable days are skipped (My schedule).</CardDescription></CardHeader>
        <CardContent><ul className="divide-y divide-line">{mentor.map(ruleRow)}</ul></CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Instant notifications</CardTitle><CardDescription>Push to their devices plus a short email, the moment something happens. Never includes the message or note itself. Client notifications follow the delivery mode above.</CardDescription></CardHeader>
        <CardContent>
          <ul className="divide-y divide-line">
            {v.events.map((r) => (
              <li key={r.key} className="flex items-start gap-3 py-3">
                <RuleToggle ruleKey={r.key} name={r.name} enabled={r.enabled} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{r.name}</p>
                  <p className="text-xs text-muted">{r.description}</p>
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Recent deliveries</CardTitle></CardHeader>
        <CardContent>
          {v.logs.length === 0 ? (
            <p className="text-sm text-muted">Nothing sent yet.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {v.logs.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <span className="w-28 shrink-0 text-xs text-muted">{when(l.createdAt)}</span>
                  <span className="min-w-0 flex-1 truncate">{reminderName(l.ruleKey)} · {l.recipientName}</span>
                  <Badge tone={STATUS[l.status]?.tone ?? "neutral"} title={l.error ?? undefined}>{STATUS[l.status]?.label ?? l.status}{l.error ? `: ${l.error}` : ""}</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
