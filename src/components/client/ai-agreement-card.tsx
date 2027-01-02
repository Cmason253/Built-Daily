"use client";

import { Sparkles } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AI_PROCESSING } from "@/lib/domain/agreements";
import { acceptAiPlanning } from "@/server/agreement-actions";

/** Shown to clients who joined before AI-assisted planning was part of the agreement. */
export function AiAgreementCard() {
  const [pending, start] = useTransition();
  const accept = () => start(async () => {
    const r = await acceptAiPlanning();
    if (!r.ok) toast.error(r.error);
    else if (r.message) toast.success(r.message);
  });
  return (
    <section data-testid="ai-agreement" className="rounded-2xl border border-gold/30 bg-gold-soft p-5">
      <p className="eyebrow flex items-center gap-2"><Sparkles className="size-3.5" aria-hidden /> Updated agreement</p>
      <p className="mt-2 text-sm">Your mentor now uses AI tools to help draft your plans. Every plan is reviewed and approved by your mentor before you see it.</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="primary" disabled={pending} onClick={accept}>Accept</Button>
        <Dialog>
          <DialogTrigger asChild><Button size="sm" variant="ghost">Read it</Button></DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogTitle>{AI_PROCESSING.title}</DialogTitle>
            <DialogDescription>Version {AI_PROCESSING.version}</DialogDescription>
            <div className="mt-3 space-y-3">
              {AI_PROCESSING.sections.map((s) => (
                <div key={s.heading}>
                  <h3 className="text-xs uppercase tracking-[0.14em] text-gold">{s.heading}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-fg/90">{s.body}</p>
                </div>
              ))}
            </div>
            <Button className="mt-4" variant="primary" disabled={pending} onClick={accept}>{AI_PROCESSING.acceptLabel.replace(/\.$/, "")}</Button>
          </DialogContent>
        </Dialog>
      </div>
    </section>
  );
}
