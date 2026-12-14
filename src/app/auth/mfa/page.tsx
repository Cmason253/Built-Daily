import { AuthShell } from "@/components/auth/auth-shell";
import { MfaForm } from "@/components/auth/mfa-form";
import { dataMode } from "@/lib/config/env";

export default function MfaPage() {
  if (dataMode() === "demo") {
    return <AuthShell title="Two-factor authentication" subtitle="MFA is enforced for administrators when Supabase is configured. Not applicable in demo mode." >{null}</AuthShell>;
  }
  return (
    <AuthShell title="Two-factor authentication" subtitle="Administrator accounts require an authenticator app code.">
      <MfaForm />
    </AuthShell>
  );
}
