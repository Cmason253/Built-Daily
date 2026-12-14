"use client";
import { MoonStar, Pencil } from "lucide-react";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import { Label, Textarea } from "@/components/ui/input";
import type { DailyCheckin } from "@/lib/domain/types";
import { submitEveningCheckin } from "@/server/client-actions";

export function EveningCheckin({ existing }: { existing: DailyCheckin | null }) {
  const [editing, setEditing] = useState(!existing);
  const [form, setForm] = useState({
    wentWell: existing?.wentWell ?? "",
    challenge: existing?.challenge ?? "",
    tomorrowFocus: existing?.tomorrowFocus ?? "",
    requestMentor: existing?.mentorCheckinRequested ?? false,
  });
  const { pending, run } = useAction();
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

  return (
    <section className="rounded-2xl border border-line bg-card p-5" aria-labelledby="checkin-title">
      <div className="flex items-center justify-between">
        <h2 id="checkin-title" className="display flex items-center gap-2"><MoonStar className="size-4 text-gold" /> Evening check-in</h2>
        {!editing && <Button size="sm" variant="ghost" onClick={() => setEditing(true)}><Pencil /> Edit</Button>}
      </div>
      {!editing && existing ? (
        <dl className="mt-4 space-y-3 text-sm">
          <div><dt className="text-xs text-muted">What went well</dt><dd>{existing.wentWell ?? "—"}</dd></div>
          <div><dt className="text-xs text-muted">What challenged you</dt><dd>{existing.challenge ?? "—"}</dd></div>
          <div><dt className="text-xs text-muted">Tomorrow&apos;s focus</dt><dd>{existing.tomorrowFocus ?? "—"}</dd></div>
          {existing.mentorCheckinRequested && <p className="text-xs text-gold">Mentor check-in requested.</p>}
        </dl>
      ) : (
        <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); run(() => submitEveningCheckin(form), { onSuccess: () => setEditing(false) }); }}>
          <div className="space-y-1.5"><Label htmlFor="ww">What went well today?</Label><Textarea id="ww" rows={2} maxLength={2000} value={form.wentWell} onChange={set("wentWell")} /></div>
          <div className="space-y-1.5"><Label htmlFor="ch">What challenged you today?</Label><Textarea id="ch" rows={2} maxLength={2000} value={form.challenge} onChange={set("challenge")} /></div>
          <div className="space-y-1.5"><Label htmlFor="tf">What is your primary focus tomorrow?</Label><Textarea id="tf" rows={2} maxLength={1000} value={form.tomorrowFocus} onChange={set("tomorrowFocus")} /></div>
          <label className="flex items-start gap-3 rounded-xl border border-line bg-surface p-3 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-[#c5a76d]" checked={form.requestMentor} onChange={(e) => setForm({ ...form, requestMentor: e.target.checked })} />
            <span>Request a mentor check-in<span className="mt-0.5 block text-xs text-muted">Your mentor follows up during working hours. This is not an emergency service.</span></span>
          </label>
          <Button type="submit" variant="primary" className="w-full" disabled={pending}>{pending ? "Saving…" : "Save check-in"}</Button>
        </form>
      )}
    </section>
  );
}
