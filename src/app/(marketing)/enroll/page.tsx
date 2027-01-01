import type { Metadata } from "next";
import { EnrollForm } from "@/components/enroll/enroll-form";
import { getEnrollmentStore } from "@/lib/enrollment/store";
import { enrollmentOpen } from "@/server/enrollment/availability";
import { isPreferredCoach } from "@/lib/domain/application";

export const metadata: Metadata = { title: "Enroll · Eight-Week Private Mentorship" };
export const dynamic = "force-dynamic";

export default async function EnrollPage({ searchParams }: { searchParams: Promise<{ canceled?: string; coach?: string | string[] }> }) {
  const { canceled, coach } = await searchParams;
  const open = await enrollmentOpen();
  const plans = open ? await (await getEnrollmentStore()).listPlans() : [];

  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow !text-gold">Eight-week private mentorship</p>
        <h1 className="display mt-3 text-3xl md:text-5xl">Enroll</h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted">
          Tell us about yourself and choose how to pay. Your answers go straight into your program, so your mentor is ready for your first session.
          Takes about 8 minutes.
        </p>
      </div>
      {canceled && <p role="status" className="rounded-lg border border-line bg-card px-4 py-3 text-sm text-muted">Payment was cancelled and nothing was charged. You can submit again below whenever you&apos;re ready.</p>}
      {open && plans.length > 0 ? (
        <EnrollForm plans={plans} defaultCoach={isPreferredCoach(coach) ? coach : ""} />
      ) : (
        <p className="inline-block rounded-full border border-gold/30 bg-gold-soft px-4 py-2 text-xs text-gold">Online enrollment opens soon.</p>
      )}
    </div>
  );
}
