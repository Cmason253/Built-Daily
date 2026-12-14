import type { Metadata } from "next";
import { BigThree, GoalsBoard } from "@/components/shared/goals";
import { getClientHome } from "@/lib/dal/client";
import { startOfWeek } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Goals" };

export default async function GoalsPage() {
  const h = await getClientHome();
  const clientId = h.data.profile.id;
  const weekStart = startOfWeek(h.summary.today);
  const week = h.data.bigThree?.find((b) => b.weekStart === weekStart);
  const names: Record<string, string> = { [clientId]: "You" };
  if (h.mentor) names[h.mentor.id] = h.mentor.preferredName ?? h.mentor.fullName.split(" ")[0];
  return (
    <div className="space-y-6 animate-fade-up">
      <header><p className="eyebrow">Purpose</p><h1 className="display mt-2 text-2xl">Goals</h1></header>
      <BigThree clientId={clientId} weekStart={weekStart} items={week?.items ?? []} role="client" />
      <GoalsBoard clientId={clientId} goals={h.data.goals} role="client" names={names} />
    </div>
  );
}
