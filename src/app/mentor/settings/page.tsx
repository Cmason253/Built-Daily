import type { Metadata } from "next";
import { SettingsForm } from "@/components/mentor/settings-form";
import { requireStaff } from "@/lib/auth/viewer";
import { getRepository } from "@/lib/repo";

export const metadata: Metadata = { title: "My schedule" };

export default async function SettingsPage() {
  const viewer = await requireStaff();
  const settings = await (await getRepository()).getMentorSettings(viewer.id);
  return (
    <div className="max-w-4xl animate-fade-up">
      <p className="eyebrow">Settings</p>
      <h1 className="display mt-1 text-2xl">My schedule</h1>
      <p className="mt-1 mb-6 text-sm text-muted">Your coaching rhythm. Everything in the Command Center follows these settings.</p>
      <SettingsForm settings={settings} />
    </div>
  );
}
