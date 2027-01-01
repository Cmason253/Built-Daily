import { z } from "zod";

/** Public "Apply for mentorship" form: for people who want a call before they pay. */

export const BEST_TIMES = {
  morning: "Morning (8–11 AM)",
  midday: "Midday (11 AM–1 PM)",
  afternoon: "Afternoon (1–5 PM)",
  evening: "Early evening (5–7 PM)",
  any: "Any time",
} as const;
export type BestTime = keyof typeof BEST_TIMES;

/** Coaches a visitor can ask for, by the slug migration 38's public_coaches table uses. Same people as /coaches. */
export const PREFERRED_COACHES = { ike: "Ike Ohanson", corey: "Corey Mason" } as const;
export type PreferredCoach = keyof typeof PREFERRED_COACHES;
export const isPreferredCoach = (v: unknown): v is PreferredCoach => typeof v === "string" && Object.hasOwn(PREFERRED_COACHES, v);

export const applicationSchema = z.object({
  name: z.string().trim().min(1, "Please enter your name.").max(120),
  email: z.string().trim().toLowerCase().max(320).pipe(z.email("Please enter a valid email address.")),
  phone: z.string().trim().min(7, "Please enter a phone number so a coach can call you.").max(32).regex(/^[0-9+(). -]+$/, "Please check your phone number."),
  occupation: z.string().trim().max(120, "Please shorten your occupation.").optional().default(""),
  isBusinessOwner: z.enum(["yes", "no", ""]).optional().default(""),
  goal: z.string().trim().min(5, "Please share your main goal.").max(1000, "Please keep it under 1,000 characters."),
  obstacle: z.string().trim().max(1000, "Please keep it under 1,000 characters.").optional().default(""),
  heardFrom: z.string().trim().max(120).optional().default(""),
  bestTime: z.enum(Object.keys(BEST_TIMES) as [BestTime, ...BestTime[]], { message: "Please choose the best time to call." }),
  preferredCoach: z.union([z.enum(Object.keys(PREFERRED_COACHES) as [PreferredCoach, ...PreferredCoach[]]), z.literal("")], { message: "Please choose a coach from the list." }).optional().default(""),
  consent: z.boolean().refine((v) => v === true, { message: "Please agree so we can contact you." }),
  website: z.string().max(0).optional().default(""), // honeypot
});
export type ApplicationInput = z.input<typeof applicationSchema>;
export type Application = z.output<typeof applicationSchema>;
