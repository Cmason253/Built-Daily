"use client";

import { CheckCircle2, PhoneCall } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";
import { BEST_TIMES, PREFERRED_COACHES, type BestTime, type PreferredCoach } from "@/lib/domain/application";
import { submitApplication } from "@/server/contact-actions";

export function ApplyForm({ defaultCoach = "" }: { defaultCoach?: PreferredCoach | "" }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  if (sent) {
    return (
      <div role="status" className="flex flex-col items-start gap-4 rounded-2xl border border-line bg-card p-8">
        <CheckCircle2 className="size-7 text-gold" />
        <h2 className="display text-2xl">Application received.</h2>
        <p className="text-sm leading-relaxed text-muted">
          Thanks. A BUILT DAILY coach will call you at the time you picked, usually within 1–2 business days. Ready sooner? You can enroll any time.
        </p>
        <Button asChild variant="outline"><Link href="/enroll">See enrollment options</Link></Button>
      </div>
    );
  }

  const v = (fd: FormData, k: string) => String(fd.get(k) ?? "");
  return (
    <form
      className="space-y-5 rounded-2xl border border-line bg-card p-6 md:p-8"
      action={(fd) => start(async () => {
        setError(null);
        const r = await submitApplication({
          name: v(fd, "name"), email: v(fd, "email"), phone: v(fd, "phone"), occupation: v(fd, "occupation"),
          isBusinessOwner: v(fd, "isBusinessOwner") as "yes" | "no" | "", goal: v(fd, "goal"), obstacle: v(fd, "obstacle"),
          heardFrom: v(fd, "heardFrom"), bestTime: v(fd, "bestTime") as BestTime, preferredCoach: v(fd, "preferredCoach") as PreferredCoach | "", consent: fd.get("consent") === "on",
          website: v(fd, "website"),
        });
        if (r.ok) setSent(true);
        else setError(r.error);
      })}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor="a-name">Name</Label><Input id="a-name" name="name" required maxLength={120} autoComplete="name" /></div>
        <div className="space-y-1.5"><Label htmlFor="a-email">Email</Label><Input id="a-email" name="email" type="email" required maxLength={320} autoComplete="email" /></div>
        <div className="space-y-1.5"><Label htmlFor="a-phone">Phone</Label><Input id="a-phone" name="phone" type="tel" required minLength={7} maxLength={32} autoComplete="tel" /></div>
        <div className="space-y-1.5">
          <Label htmlFor="a-time">Best time to call</Label>
          <NativeSelect id="a-time" name="bestTime" required defaultValue="">
            <option value="" disabled>Choose one</option>
            {Object.entries(BEST_TIMES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </NativeSelect>
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="a-coach">Preferred coach <span className="text-subtle">(optional)</span></Label>
          <NativeSelect id="a-coach" name="preferredCoach" defaultValue={defaultCoach}>
            <option value="">No preference: match me with the best fit</option>
            {Object.entries(PREFERRED_COACHES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </NativeSelect>
          <p className="text-xs text-subtle">Not sure? <a href="/coaches" className="text-gold underline-offset-4 hover:underline">Meet the coaches</a>.</p>
        </div>
        <div className="space-y-1.5"><Label htmlFor="a-occ">What do you do? <span className="text-subtle">(optional)</span></Label><Input id="a-occ" name="occupation" maxLength={120} autoComplete="organization-title" /></div>
        <div className="space-y-1.5">
          <Label htmlFor="a-owner">Own a business? <span className="text-subtle">(optional)</span></Label>
          <NativeSelect id="a-owner" name="isBusinessOwner" defaultValue="">
            <option value="">Prefer not to say</option><option value="yes">Yes</option><option value="no">No</option>
          </NativeSelect>
        </div>
      </div>
      <div className="space-y-1.5"><Label htmlFor="a-goal">What&apos;s the main thing you want to change in the next eight weeks?</Label><Textarea id="a-goal" name="goal" required minLength={5} maxLength={1000} rows={3} /></div>
      <div className="space-y-1.5"><Label htmlFor="a-obstacle">What&apos;s gotten in the way so far? <span className="text-subtle">(optional)</span></Label><Textarea id="a-obstacle" name="obstacle" maxLength={1000} rows={3} /></div>
      <div className="space-y-1.5"><Label htmlFor="a-heard">How did you hear about BUILT DAILY? <span className="text-subtle">(optional)</span></Label><Input id="a-heard" name="heardFrom" maxLength={120} placeholder="Instagram, a friend, Google…" /></div>
      {/* Honeypot: hidden from people, filled by bots. */}
      <div className="hidden" aria-hidden><label htmlFor="a-website">Website</label><input id="a-website" name="website" tabIndex={-1} autoComplete="off" /></div>
      <label className="flex items-start gap-3 text-sm text-muted">
        <input type="checkbox" name="consent" required className="mt-0.5 size-4 shrink-0 accent-[#c5a76d]" />
        <span>
          BUILT DAILY can call, text or email me about the mentorship. I&apos;ve read the <a href="/privacy" className="underline underline-offset-4">Privacy Policy</a> and{" "}
          <a href="/consumer-health-data" className="underline underline-offset-4">Consumer Health Data Privacy Policy</a>.
        </span>
      </label>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">{error}</p>}
      <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending}><PhoneCall /> {pending ? "Sending…" : "Request a call"}</Button>
      <p className="text-center text-xs text-subtle">No payment needed. It takes about a minute.</p>
    </form>
  );
}
