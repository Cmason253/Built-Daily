import { cn } from "@/lib/utils";

/** BUILT DAILY mark: three ascending courses — built one day at a time. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-7", className)} aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="7" fill="none" stroke="currentColor" strokeOpacity="0.35" />
      <rect x="8" y="19" width="16" height="4" rx="1" fill="currentColor" />
      <rect x="8" y="13" width="11" height="4" rx="1" fill="currentColor" fillOpacity="0.75" />
      <rect x="8" y="7" width="6" height="4" rx="1" fill="currentColor" fillOpacity="0.5" />
    </svg>
  );
}

export function Logo({ className, showTagline = false }: { className?: string; showTagline?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-gold", className)}>
      <LogoMark />
      <span className="flex flex-col leading-none">
        <span className="display text-[0.95rem] tracking-[0.28em] text-fg">BUILT DAILY</span>
        {showTagline && <span className="mt-1 text-[0.55rem] tracking-[0.36em] text-gold">MIND. BODY. PURPOSE.</span>}
      </span>
    </span>
  );
}
