import { AuthShell } from "@/components/auth/auth-shell";
import { MfaForm } from "@/components/auth/mfa-form";
import { dataMode } from "@/lib/config/env";

export default async function MfaPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (dataMode() === "demo") {
    return <AuthShell title="Two-factor authentication" subtitle="MFA is enforced for mentors and administrators when Supabase is configured. Not applicable in demo mode." >{null}</AuthShell>;
  }
  return (
    <AuthShell title="Two-factor authentication" subtitle="Mentor and administrator accounts require an authenticator app code.">
      <MfaForm next={next} />
    </AuthShell>
  );
}
