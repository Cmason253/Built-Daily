import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/legal-page";
import { HEALTH_DATA } from "@/lib/content/legal";

export const metadata: Metadata = { title: HEALTH_DATA.title, description: HEALTH_DATA.summary };

export default function Page() {
  return <LegalPage doc={HEALTH_DATA} />;
}
