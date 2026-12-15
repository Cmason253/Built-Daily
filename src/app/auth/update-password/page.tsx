import { AuthShell } from "@/components/auth/auth-shell";
import { UpdatePasswordForm } from "@/components/auth/forms";
import { dataMode } from "@/lib/config/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

async function signedInEmail(): Promise<string | null> {
  if (dataMode() !== "supabase") return null;
  const { data } = await (await createSupabaseServerClient()).auth.getUser();
  return data.user?.email ?? null;
}

export default async function UpdatePasswordPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const welcome = (await searchParams).welcome === "1";
  const email = await signedInEmail();
  return welcome ? (
    <AuthShell title="Welcome to BUILT DAILY" subtitle="Set a password (at least 12 characters), then finish onboarding. Your application answers are already filled in.">
      <UpdatePasswordForm welcome email={email} />
    </AuthShell>
  ) : (
    <AuthShell title="Choose a new password" subtitle="At least 12 characters.">
      <UpdatePasswordForm email={email} />
    </AuthShell>
  );
}
