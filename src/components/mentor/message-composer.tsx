"use client";
import { Info } from "lucide-react";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { NativeSelect, Textarea } from "@/components/ui/input";
import type { PriorityTrigger } from "@/lib/domain/priorities";
import { DEFAULT_TEMPLATES, fillTemplate, templateForTrigger, type TemplateCategory } from "@/lib/domain/templates";
import { sendMentorMessage } from "@/server/mentor-actions";

/** Draft from a saved template; the mentor edits and explicitly sends. In-app only. */
export function MessageComposer({ clientId, clientName, firstName, trigger, priorityKey, children }: { clientId: string; clientName: string; firstName: string; trigger?: PriorityTrigger; priorityKey?: string; children: React.ReactNode }) {
  const initial = trigger ? templateForTrigger(trigger) : "weekly_progress";
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<TemplateCategory>(initial);
  const [body, setBody] = useState(fillTemplate(DEFAULT_TEMPLATES[initial].body, firstName));
  const { pending, run } = useAction();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <DialogTitle>Message {clientName}</DialogTitle>
        <DialogDescription>Start from a template, make it personal, then send.</DialogDescription>
        <div className="mt-5 space-y-3">
          <NativeSelect aria-label="Template" value={category} onChange={(e) => { const c = e.target.value as TemplateCategory; setCategory(c); setBody(fillTemplate(DEFAULT_TEMPLATES[c].body, firstName)); }}>
            {Object.entries(DEFAULT_TEMPLATES).map(([k, t]) => <option key={k} value={k}>{t.title}</option>)}
          </NativeSelect>
          <Textarea aria-label="Message" value={body} onChange={(e) => setBody(e.target.value)} rows={6} maxLength={8000} />
          <p className="flex gap-2 text-[0.7rem] leading-relaxed text-subtle"><Info className="mt-px size-3.5 shrink-0" />Delivered inside the app only. {priorityKey ? "Sending also marks this priority complete." : ""}</p>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="primary" disabled={pending || !body.trim()} onClick={() => run(() => sendMentorMessage({ clientId, body, priorityKey }), { onSuccess: () => setOpen(false) })}>
            {pending ? "Sending…" : "Send message"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
