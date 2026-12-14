"use client";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function MentorError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto mt-24 max-w-md text-center">
      <TriangleAlert className="mx-auto size-6 text-warning" />
      <h1 className="display mt-4 text-xl">Something went wrong loading this page.</h1>
      <p className="mt-2 text-sm text-muted">No changes were lost. Try again in a moment.</p>
      <Button className="mt-6" onClick={reset}>Try again</Button>
    </div>
  );
}
