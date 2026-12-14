import { AuthShell } from "@/components/auth/auth-shell";
import { UpdatePasswordForm } from "@/components/auth/forms";

export default async function UpdatePasswordPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const welcome = (await searchParams).welcome === "1";
  return welcome ? (
    <AuthShell title="Welcome to BUILT DAILY" subtitle="Set a password (at least 12 characters), then finish onboarding. Your application answers are already filled in.">
      <UpdatePasswordForm welcome />
    </AuthShell>
  ) : (
    <AuthShell title="Choose a new password" subtitle="At least 12 characters.">
      <UpdatePasswordForm />
    </AuthShell>
  );
}
