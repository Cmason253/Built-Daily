"use client";
import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label, NativeSelect } from "@/components/ui/input";
import { DAY_BLOCKS, formatHhmm } from "@/lib/domain/routine";
import type { Habit } from "@/lib/domain/types";
import { adjustMyCommitment } from "@/server/client-actions";

/** Client's own settings for one commitment: reminder always; time and section only if the mentor allowed it. */
export function AdjustCommitment({ habit }: { habit: Habit }) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useAction();
  const canMove = !!habit.clientCanAdjust;
  const [time, setTime] = useState(habit.scheduledTime ?? "");
  const [block, setBlock] = useState<string>(habit.dayBlock ?? "");
  const [reminder, setReminder] = useState(!!habit.reminderTime);
  if (!canMove && !habit.scheduledTime) return null; // nothing the client can change

  const save = () =>
    run(() => adjustMyCommitment({ habitId: habit.id, scheduledTime: canMove ? time || null : habit.scheduledTime ?? null, dayBlock: canMove ? block || null : habit.dayBlock ?? null, reminder: reminder && !!(canMove ? time : habit.scheduledTime) }), { onSuccess: () => setOpen(false) });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" className="rounded-md p-1.5 text-subtle hover:text-fg cursor-pointer" aria-label={`Adjust ${habit.title}`}><SlidersHorizontal className="size-3.5" /></button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{habit.title}</DialogTitle>
        <DialogDescription>
          {canMove ? "Your mentor lets you set when this happens." : `Your mentor scheduled this for ${formatHhmm(habit.scheduledTime!)}.`}
        </DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
          {canMove && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label htmlFor={`t-${habit.id}`}>Time</Label><Input id={`t-${habit.id}`} type="time" value={time} onChange={(e) => setTime(e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor={`b-${habit.id}`}>Part of the day</Label>
                <NativeSelect id={`b-${habit.id}`} value={block} onChange={(e) => setBlock(e.target.value)}>
                  <option value="">Based on the time</option>
                  {DAY_BLOCKS.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
                </NativeSelect>
              </div>
            </div>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={reminder} onChange={(e) => setReminder(e.target.checked)} disabled={canMove ? !time : false} className="size-4 accent-[#c5a76d]" />
            Remind me at this time
          </label>
          <p className="text-xs text-muted">Reminders arrive as a notification on devices where you turned notifications on (Settings).</p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
