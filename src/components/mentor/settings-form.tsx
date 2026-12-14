"use client";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";
import type { MentorSettings } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { saveMySettings } from "@/server/settings-actions";

const DAYS = [
  { d: 1, s: "Mon", l: "Monday" }, { d: 2, s: "Tue", l: "Tuesday" }, { d: 3, s: "Wed", l: "Wednesday" }, { d: 4, s: "Thu", l: "Thursday" },
  { d: 5, s: "Fri", l: "Friday" }, { d: 6, s: "Sat", l: "Saturday" }, { d: 0, s: "Sun", l: "Sunday" },
];
type DayState = "work" | "off" | "unavailable";
const TIMEZONES = ["America/Los_Angeles", "America/Denver", "America/Phoenix", "America/Chicago", "America/New_York", "America/Anchorage", "Pacific/Honolulu", "Asia/Jerusalem", "Europe/London", "UTC"];

function Section({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 border-t border-line py-6 md:grid-cols-[240px_minmax(0,1fr)]">
      <div><h2 className="text-sm font-medium">{title}</h2><p className="mt-1 text-xs text-muted">{description}</p></div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

export function SettingsForm({ settings }: { settings: MentorSettings }) {
  const { pending, run } = useAction();
  const initial = Object.fromEntries(DAYS.map(({ d }) => [d, settings.workingDays.includes(d) ? "work" : settings.unavailableDays.includes(d) ? "unavailable" : "off"])) as Record<number, DayState>;
  const [days, setDays] = useState(initial);
  const cycle = (d: number) => setDays({ ...days, [d]: days[d] === "work" ? "off" : days[d] === "off" ? "unavailable" : "work" });
  const tzs = TIMEZONES.includes(settings.timezone) ? TIMEZONES : [settings.timezone, ...TIMEZONES];

  function submit(f: FormData) {
    const s = (k: string) => String(f.get(k) ?? "");
    run(() => saveMySettings({
      timezone: s("timezone"),
      workingDays: DAYS.filter(({ d }) => days[d] === "work").map(({ d }) => d),
      unavailableDays: DAYS.filter(({ d }) => days[d] === "unavailable").map(({ d }) => d),
      workdayStart: s("workdayStart"), workdayEnd: s("workdayEnd"),
      morningReviewTime: s("morningReviewTime"), afternoonReviewTime: s("afternoonReviewTime"),
      weeklyPrepDay: Number(s("weeklyPrepDay")),
      sessionDurationMinutes: Number(s("sessionDurationMinutes")), bufferMinutes: Number(s("bufferMinutes")),
      awayMessage: s("awayMessage"),
    }));
  }

  return (
    <form action={submit}>
      <Section title="Working days" description="Tap to cycle: working → off → unavailable. Unavailable days (e.g. Shabbat) carry no expectation of replies, and snoozes skip them.">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Working days">
          {DAYS.map(({ d, s, l }) => (
            <button key={d} type="button" onClick={() => cycle(d)} aria-label={`${l}: ${days[d] === "work" ? "working" : days[d] === "off" ? "off" : "unavailable"}`}
              className={cn("w-16 rounded-xl border px-2 py-2 text-center text-xs cursor-pointer transition-colors",
                days[d] === "work" && "border-gold/60 bg-gold-soft text-fg",
                days[d] === "off" && "border-line text-muted",
                days[d] === "unavailable" && "border-line bg-surface text-subtle line-through")}>
              <span className="block font-medium">{s}</span>
              <span className="mt-0.5 block text-[0.6rem] uppercase tracking-wider no-underline">{days[d] === "work" ? "Work" : days[d] === "off" ? "Off" : "Unavail."}</span>
            </button>
          ))}
        </div>
        <div className="grid max-w-md grid-cols-2 gap-3">
          <div className="space-y-1.5"><Label htmlFor="s-start">Workday starts</Label><Input id="s-start" name="workdayStart" type="time" required defaultValue={settings.workdayStart} /></div>
          <div className="space-y-1.5"><Label htmlFor="s-end">Workday ends</Label><Input id="s-end" name="workdayEnd" type="time" required defaultValue={settings.workdayEnd} /></div>
        </div>
        <div className="max-w-md space-y-1.5"><Label htmlFor="s-tz">Time zone</Label>
          <NativeSelect id="s-tz" name="timezone" defaultValue={settings.timezone}>{tzs.map((t) => <option key={t} value={t}>{t.replace(/_/g, " ")}</option>)}</NativeSelect>
        </div>
      </Section>

      <Section title="Daily reviews" description="The Command Center switches between morning and afternoon review automatically. Snoozed priorities return at these times.">
        <div className="grid max-w-md grid-cols-2 gap-3">
          <div className="space-y-1.5"><Label htmlFor="s-am">Morning review</Label><Input id="s-am" name="morningReviewTime" type="time" required defaultValue={settings.morningReviewTime} /></div>
          <div className="space-y-1.5"><Label htmlFor="s-pm">Afternoon review</Label><Input id="s-pm" name="afternoonReviewTime" type="time" required defaultValue={settings.afternoonReviewTime} /></div>
        </div>
        <div className="max-w-md space-y-1.5"><Label htmlFor="s-prep">Weekly preparation</Label>
          <NativeSelect id="s-prep" name="weeklyPrepDay" defaultValue={settings.weeklyPrepDay}>{DAYS.map(({ d, l }) => <option key={d} value={d}>{l}</option>)}</NativeSelect>
        </div>
      </Section>

      <Section title="Sessions" description="Defaults for mentorship calls and booking.">
        <div className="grid max-w-md grid-cols-2 gap-3">
          <div className="space-y-1.5"><Label htmlFor="s-dur">Session length (min)</Label><Input id="s-dur" name="sessionDurationMinutes" type="number" min={15} max={180} step={5} required defaultValue={settings.sessionDurationMinutes} /></div>
          <div className="space-y-1.5"><Label htmlFor="s-buf">Buffer between (min)</Label><Input id="s-buf" name="bufferMinutes" type="number" min={0} max={120} step={5} required defaultValue={settings.bufferMinutes} /></div>
        </div>
      </Section>

      <Section title="Away message" description="Shown to clients who message outside your working hours. Keep the crisis line in it.">
        <Textarea id="s-away" name="awayMessage" aria-label="Away message" rows={4} maxLength={1000} defaultValue={settings.awayMessage ?? ""} />
      </Section>

      <div className="flex justify-end border-t border-line pt-6">
        <Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : "Save schedule"}</Button>
      </div>
    </form>
  );
}
