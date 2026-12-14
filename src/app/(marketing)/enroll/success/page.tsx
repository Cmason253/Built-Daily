import { MailCheck } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata = { title: "You're enrolled · BUILT DAILY" };

/** Stripe returns here after payment. The account is created by the verified webhook, not by this page. */
export default function EnrollSuccessPage() {
  return (
    <div className="mx-auto max-w-md space-y-5 rounded-2xl border border-line bg-card p-6 text-center md:p-8">
      <MailCheck className="mx-auto size-8 text-gold" />
      <h1 className="display text-2xl">You&apos;re in.</h1>
      <p className="text-sm leading-relaxed text-muted">
        Payment received. Within a few minutes you&apos;ll get an email from BUILT DAILY with a link to set your password.
        After that, onboarding takes about 10 minutes. Your answers are already filled in.
      </p>
      <p className="text-xs text-subtle">No email after 15 minutes? Check spam, then reply to your Stripe receipt and we&apos;ll sort it out.</p>
      <Button asChild variant="outline"><Link href="/login">Go to client login</Link></Button>
    </div>
  );
}
