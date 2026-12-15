import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/legal-page";
import { TERMS } from "@/lib/content/legal";

export const metadata: Metadata = { title: TERMS.title, description: TERMS.summary };

export default function Page() {
  return <LegalPage doc={TERMS} />;
}
