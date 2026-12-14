import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function ClientNotFound() {
  return (
    <div className="mx-auto mt-24 max-w-md text-center">
      <h1 className="display text-xl">Client not found</h1>
      <p className="mt-2 text-sm text-muted">This client doesn&apos;t exist or isn&apos;t assigned to you.</p>
      <Button asChild className="mt-6"><Link href="/mentor/clients">Back to clients</Link></Button>
    </div>
  );
}
