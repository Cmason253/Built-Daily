"use client";

import { CheckCircle2, Send } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";
import { CONTACT_TOPICS, type ContactTopic } from "@/lib/domain/contact";
import { sendContactMessage } from "@/server/contact-actions";

export function ContactForm({ initialTopic }: { initialTopic?: ContactTopic }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  if (sent) {
    return (
      <div role="status" className="flex flex-col items-start gap-4 rounded-2xl border border-line bg-card p-8">
        <CheckCircle2 className="size-7 text-gold" />
        <h2 className="display text-2xl">Message sent.</h2>
        <p className="text-sm leading-relaxed text-muted">Thanks for reaching out. You&apos;ll hear back within 1–2 business days.</p>
        <Button variant="outline" onClick={() => setSent(false)}>Send another message</Button>
      </div>
    );
  }

  return (
    <form
      className="space-y-5 rounded-2xl border border-line bg-card p-6 md:p-8"
      action={(fd) => start(async () => {
        setError(null);
        const r = await sendContactMessage({
          name: String(fd.get("name") ?? ""), email: String(fd.get("email") ?? ""), phone: String(fd.get("phone") ?? ""),
          topic: String(fd.get("topic") ?? "") as ContactTopic, message: String(fd.get("message") ?? ""), website: String(fd.get("website") ?? ""),
        });
        if (r.ok) setSent(true);
        else setError(r.error);
      })}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor="c-name">Name</Label><Input id="c-name" name="name" required maxLength={120} autoComplete="name" /></div>
        <div className="space-y-1.5"><Label htmlFor="c-email">Email</Label><Input id="c-email" name="email" type="email" required maxLength={320} autoComplete="email" /></div>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor="c-phone">Phone <span className="text-subtle">(optional)</span></Label><Input id="c-phone" name="phone" type="tel" maxLength={32} autoComplete="tel" /></div>
        <div className="space-y-1.5">
          <Label htmlFor="c-topic">Topic</Label>
          <NativeSelect id="c-topic" name="topic" required defaultValue={initialTopic ?? ""}>
            <option value="" disabled>Choose one</option>
            {Object.entries(CONTACT_TOPICS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </NativeSelect>
        </div>
      </div>
      <div className="space-y-1.5"><Label htmlFor="c-message">Message</Label><Textarea id="c-message" name="message" required minLength={10} maxLength={2000} rows={6} /></div>
      {/* Honeypot: hidden from people, filled by bots. */}
      <div className="hidden" aria-hidden><label htmlFor="c-website">Website</label><input id="c-website" name="website" tabIndex={-1} autoComplete="off" /></div>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">{error}</p>}
      <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending}><Send /> {pending ? "Sending…" : "Send message"}</Button>
      <p className="text-center text-xs text-subtle">We use your details only to reply. See the <a href="/privacy" className="underline underline-offset-4">Privacy Policy</a>.</p>
    </form>
  );
}
