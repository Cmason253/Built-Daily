import { notFound } from "next/navigation";
import { z } from "zod";
import { DemoCheckout } from "@/components/enroll/demo-checkout";
import { dataMode } from "@/lib/config/env";
import { planDetail, planHeadline } from "@/lib/domain/enrollment";
import { getEnrollmentStore } from "@/lib/enrollment/store";

export const dynamic = "force-dynamic";

/** Demo mode only: a simulated checkout page. Real payments go to Stripe Checkout. */
export default async function DemoCheckoutPage({ searchParams }: { searchParams: Promise<{ application?: string }> }) {
  if (dataMode() !== "demo") notFound();
  const id = z.uuid().safeParse((await searchParams).application);
  if (!id.success) notFound();
  const store = await getEnrollmentStore();
  const app = await store.getApplication(id.data);
  const plan = app && (await store.listPlans()).find((p) => p.id === app.planId);
  if (!app || !plan || app.status === "provisioned") notFound();
  const due = plan.kind === "one_time" ? plan.totalCents : plan.installmentCents;

  return (
    <div className="mx-auto max-w-md space-y-6 rounded-2xl border border-line bg-card p-6 md:p-8">
      <div>
        <p className="eyebrow">Demo checkout</p>
        <h1 className="display mt-2 text-2xl">{plan.name}</h1>
        <p className="mt-1 text-gold">{planHeadline(plan)}</p>
        <p className="mt-2 text-xs leading-relaxed text-muted">{planDetail(plan)}</p>
      </div>
      <p className="rounded-lg border border-warning/30 bg-warning/5 px-4 py-3 text-xs leading-relaxed text-muted">
        Demo mode: no card is charged. In production this step is Stripe Checkout.
      </p>
      <DemoCheckout applicationId={app.id} amountLabel={new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: due % 100 ? 2 : 0 }).format(due / 100)} />
    </div>
  );
}
