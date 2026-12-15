import type { Metadata } from "next";
import { SettingsForm } from "@/components/mentor/settings-form";
import { NotificationSettings } from "@/components/notify/notification-settings";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/viewer";
import { getNotifyStore } from "@/lib/notify/store";
import { getRepository } from "@/lib/repo";

export const metadata: Metadata = { title: "My schedule" };

export default async function SettingsPage() {
  const viewer = await requireStaff();
  const notify = await getNotifyStore();
  const [settings, vapid, emailUpdates] = await Promise.all([
    (await getRepository()).getMentorSettings(viewer.id),
    notify.vapidPublicKey(),
    notify.emailUpdates(viewer.id),
  ]);
  return (
    <div className="max-w-4xl animate-fade-up">
      <p className="eyebrow">Settings</p>
      <h1 className="display mt-1 text-2xl">My schedule</h1>
      <p className="mt-1 mb-6 text-sm text-muted">Your coaching rhythm. Everything in the Command Center follows these settings.</p>
      <Card className="mb-6">
        <CardHeader><CardTitle>Notifications</CardTitle></CardHeader>
        <CardContent><NotificationSettings vapidPublicKey={vapid} emailUpdates={emailUpdates} /></CardContent>
      </Card>
      <SettingsForm settings={settings} />
    </div>
  );
}
