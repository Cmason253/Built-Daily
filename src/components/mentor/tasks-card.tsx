"use client";
import { ListTodo, Plus } from "lucide-react";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";
import { formatDateKey } from "@/lib/domain/dates";
import type { MentorTask } from "@/lib/domain/types";
import { createMentorTask, setTaskCompleted } from "@/server/mentor-actions";

export function AddTaskDialog({ clients, defaultClientId, children }: { clients: { id: string; name: string }[]; defaultClientId?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useAction();
  function submit(form: FormData) {
    const clientId = (form.get("clientId") as string) || null;
    run(
      () => createMentorTask({
        clientId,
        title: String(form.get("title") ?? ""),
        notes: String(form.get("notes") ?? ""),
        priority: String(form.get("priority") ?? "medium"),
        showInPriorities: form.get("showInPriorities") === "on",
        dueDate: (form.get("dueDate") as string) || null,
      }),
      { onSuccess: () => setOpen(false) },
    );
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <DialogTitle>New task</DialogTitle>
        <DialogDescription>Administrative task, or a manual entry in Today&apos;s Priorities.</DialogDescription>
        <form action={submit} className="mt-5 space-y-3">
          <div className="space-y-1.5"><Label htmlFor="t-title">Task</Label><Input id="t-title" name="title" required minLength={2} maxLength={200} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="t-client">Client</Label>
              <NativeSelect id="t-client" name="clientId" defaultValue={defaultClientId ?? ""}>
                <option value="">No client</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </NativeSelect>
            </div>
            <div className="space-y-1.5"><Label htmlFor="t-priority">Priority</Label>
              <NativeSelect id="t-priority" name="priority" defaultValue="medium"><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></NativeSelect>
            </div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="t-due">Due date</Label><Input id="t-due" name="dueDate" type="date" /></div>
          <div className="space-y-1.5"><Label htmlFor="t-notes">Notes</Label><Textarea id="t-notes" name="notes" maxLength={2000} rows={3} /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="showInPriorities" defaultChecked={!!defaultClientId} className="size-4 accent-[#c5a76d]" /> Show in Today&apos;s Priorities (requires a client)</label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : "Add task"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TaskRow({ task, clientName }: { task: MentorTask; clientName?: string }) {
  const { pending, run } = useAction();
  return (
    <li className="flex items-start gap-3 py-2.5">
      <Checkbox className="mt-0.5" disabled={pending} aria-label={`Complete: ${task.title}`}
        onCheckedChange={() => run(() => setTaskCompleted({ taskId: task.id, completed: true }), { undo: () => setTaskCompleted({ taskId: task.id, completed: false }) })} />
      <div className="min-w-0 flex-1">
        <p className="text-sm">{task.title}</p>
        {task.notes && <p className="mt-1 line-clamp-4 whitespace-pre-line break-words text-xs leading-relaxed text-muted">{task.notes}</p>}
        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[0.7rem] text-muted">
          {clientName && <span>{clientName}</span>}
          {task.dueDate && <span>Due {formatDateKey(task.dueDate, { weekday: "short", month: "short", day: "numeric" })}</span>}
          {task.showInPriorities && <Badge tone="gold">In priorities</Badge>}
        </p>
      </div>
    </li>
  );
}

export function TasksCard({ tasks, clients }: { tasks: MentorTask[]; clients: { id: string; name: string }[] }) {
  const names = Object.fromEntries(clients.map((c) => [c.id, c.name]));
  return (
    <Card>
      <CardHeader>
        <CardTitle>Administrative tasks</CardTitle>
        <AddTaskDialog clients={clients}><Button size="sm" variant="ghost"><Plus /> Add</Button></AddTaskDialog>
      </CardHeader>
      <CardContent className="pt-2">
        {tasks.length === 0 ? <EmptyState icon={ListTodo} title="No open tasks" /> : (
          <ul className="divide-y divide-line">{tasks.map((t) => <TaskRow key={t.id} task={t} clientName={t.clientId ? names[t.clientId] : undefined} />)}</ul>
        )}
      </CardContent>
    </Card>
  );
}
