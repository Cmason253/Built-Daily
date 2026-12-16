/**
 * Starter routine templates. Migration 29 seeds the same five rows (fixed ids) into Supabase;
 * `scripts/print-routine-starters-sql.ts` prints the SQL from this file so the two never drift.
 */
import type { RoutineTemplate, TemplateItem } from "./routine-builder";
import type { Pillar } from "./types";

const WEEKDAYS = [1, 2, 3, 4, 5];
const t = (scheduledTime: string, title: string, pillar: Pillar, daysOfWeek: number[], description: string | null = null, isWorkout = false): TemplateItem => ({
  title, description, pillar, scheduledTime, dayBlock: null, daysOfWeek, reminder: false, clientCanAdjust: false,
  completionType: "checkbox", targetValue: null, targetUnit: null, isWorkout,
});

export const STARTER_TEMPLATES: RoutineTemplate[] = [
  {
    id: "00000000-0000-4000-8000-0000000a0001", name: "Weekday Execution", kind: "weekday", isStarter: true, createdBy: null,
    description: "A focused Monday–Friday: strong first hour, deep work early, clean shutdown.",
    items: [
      t("05:30", "Morning routine", "mind", WEEKDAYS, "Water, sunlight, no phone for the first 30 minutes."),
      t("05:45", "Journal", "mind", WEEKDAYS, "Three lines: grateful for, yesterday's win, today's focus."),
      t("06:00", "Training session", "body", WEEKDAYS, "Follow today's workout plan.", true),
      t("08:30", "Most important task first", "purpose", WEEKDAYS, "90 minutes of deep work before email."),
      t("12:30", "10-minute walk", "body", WEEKDAYS, "After lunch, outside if you can."),
      t("17:30", "Shutdown: plan tomorrow", "purpose", WEEKDAYS, "Write tomorrow's top 3, then close the laptop."),
      t("21:00", "Read 20 pages", "mind", WEEKDAYS),
      t("22:00", "Lights out", "body", WEEKDAYS, "Phone charging outside the bedroom."),
    ],
  },
  {
    id: "00000000-0000-4000-8000-0000000a0002", name: "Weekend Reset", kind: "weekend", isStarter: true, createdBy: null,
    description: "Rest with intent: move, be present, and set up the week on Sunday.",
    items: [
      t("07:00", "Slow morning, no phone", "mind", [0, 6], "First hour is yours, not your inbox."),
      t("08:00", "Long walk or active recovery", "body", [0, 6]),
      t("10:00", "Family and people time", "purpose", [0, 6], "Plan something together and be fully there."),
      t("16:00", "Weekly review", "purpose", [0], "Wins, misses, and next week's Big Three."),
      t("17:30", "Meal prep for the week", "body", [0]),
      t("21:30", "Read", "mind", [0, 6]),
    ],
  },
  {
    id: "00000000-0000-4000-8000-0000000a0003", name: "Business Owner", kind: "business_owner", isStarter: true, createdBy: null,
    description: "Protect the early hours for health and strategy, run the business, leave work at work.",
    items: [
      t("05:00", "Wake, water, sunlight", "body", WEEKDAYS),
      t("05:15", "Think time", "mind", WEEKDAYS, "Review the numbers and the week's priorities before anyone needs you."),
      t("05:45", "Training session", "body", WEEKDAYS, null, true),
      t("07:30", "Set today's top 3", "purpose", WEEKDAYS),
      t("08:00", "Deep work on growth", "purpose", WEEKDAYS, "No meetings, phone on do-not-disturb."),
      t("12:00", "Walk and a real lunch", "body", WEEKDAYS),
      t("16:30", "Follow-ups and pipeline check", "purpose", WEEKDAYS),
      t("17:30", "Hard stop", "mind", WEEKDAYS, "Leave work at work."),
      t("18:00", "Family dinner, phone away", "purpose", WEEKDAYS),
      t("21:30", "Lights out", "body", WEEKDAYS),
    ],
  },
  {
    id: "00000000-0000-4000-8000-0000000a0004", name: "Working Parent", kind: "working_parent", isStarter: true, createdBy: null,
    description: "Short, realistic blocks that fit around school runs, work and bedtime.",
    items: [
      t("05:30", "Quiet hour before the house wakes", "mind", WEEKDAYS, "Journal or plan, coffee, no phone."),
      t("06:00", "20-minute home workout", "body", WEEKDAYS, null, true),
      t("07:00", "Kids' morning, fully present", "purpose", WEEKDAYS),
      t("09:00", "Most important task", "purpose", WEEKDAYS),
      t("12:30", "Walk", "body", WEEKDAYS),
      t("17:30", "Five-minute reset before walking in", "mind", WEEKDAYS, "Sit in the car or on the step and switch roles."),
      t("18:00", "Family dinner", "purpose", WEEKDAYS),
      t("19:30", "Bedtime routine with the kids", "purpose", WEEKDAYS),
      t("21:00", "Plan tomorrow and read", "mind", WEEKDAYS),
      t("22:00", "Lights out", "body", WEEKDAYS),
    ],
  },
  {
    id: "00000000-0000-4000-8000-0000000a0005", name: "Fitness Focused", kind: "fitness", isStarter: true, createdBy: null,
    description: "Training six days a week with recovery, nutrition and sleep built in.",
    items: [
      t("05:30", "Hydrate and 10 minutes of mobility", "body", [1, 2, 3, 4, 5, 6]),
      t("06:00", "Strength session", "body", [1, 3, 5], "Follow the plan; log every set.", true),
      t("06:00", "Conditioning or Zone 2", "body", [2, 4], "30–45 minutes at a pace you can talk.", true),
      t("08:00", "Long session", "body", [6], "Longer run, ride or hike.", true),
      t("07:00", "Protein-first breakfast", "body", [1, 2, 3, 4, 5, 6]),
      t("12:30", "Steps check", "body", [1, 2, 3, 4, 5, 6], "On track for your daily step goal?"),
      t("20:30", "Stretch and journal", "mind", [0, 1, 2, 3, 4, 5, 6]),
      t("21:45", "Lights out, 8 hours", "body", [0, 1, 2, 3, 4, 5, 6]),
    ],
  },
];
