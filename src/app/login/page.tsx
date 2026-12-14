import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { DemoLogin } from "@/components/auth/demo-login";
import { PasswordLogin } from "@/components/auth/forms";
import { getViewer, homePathFor } from "@/lib/auth/viewer";
import { dataMode } from "@/lib/config/env";
import { DEMO_ACCOUNTS } from "@/lib/demo/seed";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  const viewer = await getViewer();
  if (viewer) redirect(homePathFor(viewer));
  const { reset } = await searchParams;

  if (dataMode() === "demo") {
    return (
      <AuthShell title="Choose a demo account" subtitle="Fictional data only. Sign in as the founder to see the Mentor Command Center, or as a client to see the mobile experience.">
        <DemoLogin accounts={DEMO_ACCOUNTS} />
        <p className="mt-8 text-xs leading-relaxed text-subtle">Demo mode runs without Supabase. Configure Supabase in <code className="text-muted">.env.local</code> to enable real accounts, email verification and MFA.</p>
      </AuthShell>
    );
  }
  return (
    <AuthShell title="Welcome back" subtitle="Sign in to your BUILT DAILY account.">
      <PasswordLogin notice={reset ? "Password updated. Sign in with your new password." : undefined} />
      <p className="mt-8 text-xs text-subtle">Accounts are created when you enroll. Questions? Contact your mentor.</p>
    </AuthShell>
  );
}
