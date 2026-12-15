import { z } from "zod";

export const CONTACT_TOPICS = {
  mentorship: "The mentorship program",
  enrollment: "Enrolling or payment options",
  billing: "An existing payment",
  privacy: "My data or privacy rights",
  other: "Something else",
} as const;
export type ContactTopic = keyof typeof CONTACT_TOPICS;

export const contactSchema = z.object({
  name: z.string().trim().min(1, "Please enter your name.").max(120),
  email: z.string().trim().toLowerCase().max(320).pipe(z.email("Please enter a valid email address.")),
  phone: z.string().trim().max(32).regex(/^[0-9+(). -]*$/, "Please check your phone number.").optional().default(""),
  topic: z.enum(Object.keys(CONTACT_TOPICS) as [ContactTopic, ...ContactTopic[]], { message: "Please choose a topic." }),
  message: z.string().trim().min(10, "Please write a little more (at least 10 characters).").max(2000, "Please keep it under 2,000 characters."),
  website: z.string().max(0).optional().default(""), // honeypot: real visitors never see this field
});
export type ContactInput = z.input<typeof contactSchema>;
export type ContactMessage = z.output<typeof contactSchema>;
