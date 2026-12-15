import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function LeadNotFound() {
  return (
    <div className="mx-auto mt-24 max-w-md text-center">
      <h1 className="display text-xl">Lead not found</h1>
      <p className="mt-2 text-sm text-muted">This lead doesn&apos;t exist, was deleted, or isn&apos;t yours.</p>
      <Button asChild className="mt-6"><Link href="/mentor/pipeline">Back to the pipeline</Link></Button>
    </div>
  );
}
