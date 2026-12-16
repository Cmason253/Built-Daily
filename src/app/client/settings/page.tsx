import type { Metadata } from "next";
import { ReminderEmailsToggle } from "@/components/automations/automation-controls";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProfilePhoto } from "@/components/shared/profile-photo";
import { NotificationSettings } from "@/components/notify/notification-settings";
import { NutritionToggle } from "@/components/nutrition/nutrition-checkin";
import { requireClient } from "@/lib/auth/viewer";
import { getNotifyStore } from "@/lib/notify/store";
import { getRepository } from "@/lib/repo";
import { initialsOf } from "@/lib/domain/summary";

export const metadata: Metadata = { title: "Settings · BUILT DAILY" };

export default async function ClientSettingsPage() {
  const viewer = await requireClient();
  const repo = await getRepository();
  const notify = await getNotifyStore();
  const [[data], vapid, emailUpdates] = await Promise.all([
    repo.loadClients([viewer.id], { includePrivateNotes: false, includePayments: false }),
    notify.vapidPublicKey(),
    notify.emailUpdates(viewer.id),
  ]);
  return (
    <div className="space-y-5 animate-fade-up">
      <h1 className="display text-2xl">Settings</h1>
      <Card>
        <CardHeader><CardTitle>Profile photo</CardTitle></CardHeader>
        <CardContent>
          <ProfilePhoto
            initials={initialsOf(viewer.profile.fullName)}
            src={viewer.profile.avatarUrl}
            note="Shown to your mentor and, if you've joined, Built Daily Chat."
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Notifications</CardTitle></CardHeader>
        <CardContent className="space-y-5">
          <NotificationSettings vapidPublicKey={vapid} emailUpdates={emailUpdates} />
          <ReminderEmailsToggle on={data?.clientProfile.reminderEmails !== false} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Features</CardTitle></CardHeader>
        <CardContent>
          <NutritionToggle on={data?.clientProfile.nutritionFeaturesEnabled === true} />
        </CardContent>
      </Card>
    </div>
  );
}
