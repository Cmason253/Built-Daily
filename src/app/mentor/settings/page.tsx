import type { Metadata } from "next";
import { SettingsForm } from "@/components/mentor/settings-form";
import { ProfilePhoto } from "@/components/shared/profile-photo";
import { NotificationSettings } from "@/components/notify/notification-settings";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/viewer";
import { getNotifyStore } from "@/lib/notify/store";
import { getRepository } from "@/lib/repo";
import { initialsOf } from "@/lib/domain/summary";

export const metadata: Metadata = { title: "Settings" };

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
      <h1 className="display mt-1 text-2xl">Profile &amp; schedule</h1>
      <p className="mt-1 mb-6 text-sm text-muted">Your coaching rhythm. Everything in the Command Center follows these settings.</p>
      <Card className="mb-6">
        <CardHeader><CardTitle>Profile photo</CardTitle></CardHeader>
        <CardContent>
          <ProfilePhoto
            initials={initialsOf(viewer.profile.fullName)}
            src={viewer.profile.avatarUrl}
            note="Your clients see this in messages, BUILT DAILY Chat and their Mentor tab."
          />
        </CardContent>
      </Card>
      <Card className="mb-6">
        <CardHeader><CardTitle>Notifications</CardTitle></CardHeader>
        <CardContent><NotificationSettings vapidPublicKey={vapid} emailUpdates={emailUpdates} /></CardContent>
      </Card>
      <SettingsForm settings={settings} />
    </div>
  );
}
