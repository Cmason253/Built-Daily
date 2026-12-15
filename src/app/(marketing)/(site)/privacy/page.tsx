import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/legal-page";
import { PRIVACY } from "@/lib/content/legal";

export const metadata: Metadata = { title: PRIVACY.title, description: PRIVACY.summary };

export default function Page() {
  return <LegalPage doc={PRIVACY} />;
}
