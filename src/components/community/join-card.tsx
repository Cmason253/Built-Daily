"use client";
import { MessagesSquare } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input, Label } from "@/components/ui/input";
import { COMMUNITY_GUIDELINES, COMMUNITY_NAME } from "@/lib/domain/community";
import { joinCommunity } from "@/server/community-actions";

export function JoinCommunityCard({ suggestedName }: { suggestedName: string }) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [name, setName] = useState(suggestedName);
  const [agree, setAgree] = useState(false);
  return (
    <form
      className="space-y-6 rounded-2xl border border-line bg-card p-5 md:p-7"
      onSubmit={(e) => { e.preventDefault(); run(() => joinCommunity({ displayName: name, acceptGuidelines: agree }), { onSuccess: () => router.refresh() }); }}
    >
      <div className="flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#0a84ff]/15 text-[#0a84ff]"><MessagesSquare className="size-5" /></span>
        <div>
          <h1 className="display text-xl">Join the {COMMUNITY_NAME}</h1>
          <p className="mt-1 text-sm leading-relaxed text-muted">A group chat with the other BUILT DAILY clients and your mentor. Share wins, photos and ideas, and keep each other moving.</p>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="displayName">Your name in the chat</Label>
        <Input id="displayName" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required autoComplete="nickname" />
        <p className="text-xs text-muted">This is the only thing other members see about you. Your goals, check-ins and notes stay private.</p>
      </div>
      <div className="space-y-2">
        <p className="eyebrow">Crew guidelines</p>
        <ul className="space-y-2 text-sm leading-relaxed text-muted">
          {COMMUNITY_GUIDELINES.map((g) => <li key={g} className="flex gap-2"><span className="mt-2 size-1 shrink-0 rounded-full bg-gold" />{g}</li>)}
        </ul>
        <p className="text-xs leading-relaxed text-subtle">The chat isn&apos;t monitored around the clock and isn&apos;t for emergencies. In a crisis, call or text 988, or call 911.</p>
      </div>
      <label className="flex items-start gap-3 text-sm">
        <Checkbox checked={agree} onCheckedChange={(v) => setAgree(v === true)} aria-label="I agree to the Crew guidelines" className="mt-0.5" />
        I agree to the Crew guidelines.
      </label>
      <Button type="submit" variant="primary" className="w-full" disabled={pending || !agree || name.trim().length < 2}>{pending ? "Joining…" : "Join the chat"}</Button>
    </form>
  );
}
