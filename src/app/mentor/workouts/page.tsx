import type { Metadata } from "next";
import { WorkoutLibrary } from "@/components/workouts/library";
import { loadWorkoutLibrary } from "@/lib/dal/workouts";

export const metadata: Metadata = { title: "Workouts" };

export default async function WorkoutsPage() {
  const lib = await loadWorkoutLibrary();
  return (
    <div className="space-y-6 animate-fade-up">
      <header>
        <p className="eyebrow">Workout designer</p>
        <h1 className="display mt-2 text-2xl">Workouts</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Build reusable workouts from the exercise library, then assign a weekly plan on each client&apos;s page. Each client gets their own copy to tweak.
        </p>
      </header>
      <WorkoutLibrary exercises={lib.exercises} templates={lib.templates} />
    </div>
  );
}
