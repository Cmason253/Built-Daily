import { AuthShell } from "@/components/auth/auth-shell";
import { UpdatePasswordForm } from "@/components/auth/forms";

export default function UpdatePasswordPage() {
  return (
    <AuthShell title="Choose a new password" subtitle="At least 12 characters.">
      <UpdatePasswordForm />
    </AuthShell>
  );
}
