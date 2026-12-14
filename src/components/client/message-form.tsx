"use client";
import { SendHorizontal } from "lucide-react";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { sendClientMessage } from "@/server/client-actions";

export function ClientMessageForm() {
  const [body, setBody] = useState("");
  const { pending, run } = useAction();
  return (
    <form className="mt-4 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => sendClientMessage({ body }), { onSuccess: () => setBody("") }); }}>
      <Textarea aria-label="Message your mentor" placeholder="Message your mentor…" rows={2} className="min-h-0" value={body} onChange={(e) => setBody(e.target.value)} maxLength={8000} />
      <Button type="submit" size="icon" variant="primary" disabled={pending || !body.trim()} aria-label="Send"><SendHorizontal /></Button>
    </form>
  );
}
