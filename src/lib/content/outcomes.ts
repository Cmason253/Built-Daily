/**
 * What clients walk away with, shown on the public site in place of the week-by-week outline.
 * The detailed eight-week plan is only shown to enrolled clients. Keep these as things clients build,
 * not promised results (no weight-loss, income or health claims).
 */
export const PROGRAM_OUTCOMES = [
  { pillar: "Mind", title: "A routine you actually keep", body: "Morning and evening routines built around your real schedule, not someone else's." },
  { pillar: "Mind", title: "Clarity on what matters", body: "Your priorities named every week, so the urgent stops crowding out the important." },
  { pillar: "Body", title: "A training rhythm that fits your week", body: "Realistic sessions you can sustain, with recovery planned in rather than skipped." },
  { pillar: "Body", title: "Everyday habits that support your energy", body: "Sleep, hydration and nutrition basics you can hold onto. No crash diets." },
  { pillar: "Purpose", title: "Momentum on your business or career", body: "A weekly Big Three, so the work that moves you forward gets done first." },
  { pillar: "Purpose", title: "A 90-day plan for what's next", body: "You finish week eight with a plan to keep going and a clear picture of how far you've come." },
] as const;
