import type { ClientNutritionView } from "@/lib/dal/nutrition";
import { formatDateKey } from "@/lib/domain/dates";
import { PLAN_RATING_LABELS } from "@/lib/domain/nutrition";
import { cn } from "@/lib/utils";

/** Seven days of nutrition check-ins plus the adherence numbers. Read-only; shared by client and mentor. */
export function NutritionWeek({ view, title = "This week" }: { view: Pick<ClientNutritionView, "recent" | "week" | "weekDates" | "today" | "plan">; title?: string }) {
  const by = new Map(view.recent.map((c) => [c.date, c]));
  const w = view.week;
  const goal = view.plan?.waterGlasses ?? 8;
  return (
    <section className="rounded-2xl border border-line bg-card p-5" data-testid="nutrition-week">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="display text-sm">{title}</h2>
        <p className="text-xs text-muted">{w.logged}/{w.days} days checked in</p>
      </div>
      <ol className="mt-4 grid grid-cols-7 gap-1.5 text-center">
        {view.weekDates.map((day) => {
          const c = by.get(day);
          return (
            <li key={day} title={c ? PLAN_RATING_LABELS[c.planRating] : "No check-in"} className={cn("rounded-lg border py-2", day === view.today ? "border-gold/50" : "border-line", c && c.planRating >= 4 ? "bg-gold-soft" : "bg-surface")}>
              <p className="text-[0.6rem] uppercase text-muted">{formatDateKey(day, { weekday: "narrow" })}</p>
              <p className={cn("tabular mt-1 text-xs", c ? (c.planRating >= 4 ? "text-gold" : "text-fg") : "text-subtle")}>{c ? `${c.planRating}/5` : "–"}</p>
            </li>
          );
        })}
      </ol>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div><dt className="eyebrow">On plan</dt><dd className="tabular mt-1">{w.avgRating === null ? "—" : `${w.avgRating} / 5 avg`}</dd></div>
        <div><dt className="eyebrow">Protein hit</dt><dd className="tabular mt-1">{w.proteinDays} of {w.logged || 0} days</dd></div>
        <div><dt className="eyebrow">Water</dt><dd className="tabular mt-1">{w.avgWater === null ? "—" : `${w.avgWater} avg`} <span className="text-xs text-muted">/ {goal}</span></dd></div>
        <div><dt className="eyebrow">Fruit &amp; veg</dt><dd className="tabular mt-1">{w.produceDays} of {w.logged || 0} days</dd></div>
      </dl>
    </section>
  );
}
