import type { Metadata } from "next";
import { ClientOverview } from "@/components/mentor/client-overview";
import { OnboardingCard } from "@/components/mentor/onboarding-card";
import { getClientsOverview } from "@/lib/dal/mentor";

export const metadata: Metadata = { title: "Clients" };

export default async function ClientsPage() {
  const { clients, now, timezone, onboarding } = await getClientsOverview();
  return (
    <div className="space-y-6 animate-fade-up">
      <header>
        <p className="eyebrow">Mentorship</p>
        <h1 className="display mt-2 text-3xl">Clients</h1>
        <p className="mt-1 text-sm text-muted">{clients.length} active{onboarding.length ? ` · ${onboarding.length} onboarding` : ""} · sorted by name</p>
      </header>
      <OnboardingCard rows={onboarding} now={now} />
      <ClientOverview clients={clients} now={now} timezone={timezone} />
    </div>
  );
}
