import type { Metadata } from "next";
import { DiscountCodes } from "@/components/discounts/discount-codes";
import { SettingsForm } from "@/components/mentor/settings-form";
import { ProfilePhoto } from "@/components/shared/profile-photo";
import { NotificationSettings } from "@/components/notify/notification-settings";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/viewer";
import { getNow } from "@/lib/config/env";
import { getNotifyStore } from "@/lib/notify/store";
import { getDiscountStore } from "@/lib/payments/discounts";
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
  // Discount codes: administrator only. A Stripe hiccup hides the list instead of breaking Settings.
  const discounts = viewer.isAdmin ? getDiscountStore() : null;
  const codes = discounts ? await discounts.list().catch(() => null) : null;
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
            note="Your clients see this in messages, Built Daily Chat and their Mentor tab."
          />
        </CardContent>
      </Card>
      <Card className="mb-6">
        <CardHeader><CardTitle>Notifications</CardTitle></CardHeader>
        <CardContent><NotificationSettings vapidPublicKey={vapid} emailUpdates={emailUpdates} /></CardContent>
      </Card>
      {viewer.isAdmin && (
        <Card className="mb-6" id="discounts">
          <CardHeader><CardTitle>Discount codes</CardTitle></CardHeader>
          <CardContent>
            {!discounts ? <p className="text-sm text-muted">Payments aren&apos;t set up yet. Discount codes appear here once Stripe is connected.</p>
              : codes === null ? <p className="text-sm text-danger">Couldn&apos;t load codes from Stripe. Refresh to try again.</p>
              : <DiscountCodes codes={codes} mode={discounts.mode} now={getNow().toISOString()} />}
          </CardContent>
        </Card>
      )}
      <SettingsForm settings={settings} />
    </div>
  );
}
