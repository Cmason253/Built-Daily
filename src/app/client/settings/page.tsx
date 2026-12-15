import type { Metadata } from "next";
import { ReminderEmailsToggle } from "@/components/automations/automation-controls";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireClient } from "@/lib/auth/viewer";
import { getRepository } from "@/lib/repo";

export const metadata: Metadata = { title: "Settings · BUILT DAILY" };

export default async function ClientSettingsPage() {
  const viewer = await requireClient();
  const repo = await getRepository();
  const [data] = await repo.loadClients([viewer.id], { includePrivateNotes: false, includePayments: false });
  return (
    <div className="space-y-5 animate-fade-up">
      <h1 className="display text-2xl">Settings</h1>
      <Card>
        <CardHeader><CardTitle>Notifications</CardTitle></CardHeader>
        <CardContent><ReminderEmailsToggle on={data?.clientProfile.reminderEmails !== false} /></CardContent>
      </Card>
    </div>
  );
}
