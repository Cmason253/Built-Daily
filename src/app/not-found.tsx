import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="grain grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <Logo />
        <h1 className="display mt-10 text-2xl">Page not found</h1>
        <p className="mt-2 text-sm text-muted">The page you&apos;re looking for doesn&apos;t exist.</p>
        <Button asChild className="mt-6"><Link href="/">Go home</Link></Button>
      </div>
    </div>
  );
}
