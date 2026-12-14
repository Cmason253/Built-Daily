import { cn } from "@/lib/utils";

export function Avatar({ initials, src, size = "md", className }: { initials: string; src?: string | null; size?: "sm" | "md" | "lg"; className?: string }) {
  const s = { sm: "size-8 text-[0.65rem]", md: "size-10 text-xs", lg: "size-14 text-base" }[size];
  return (
    <span className={cn("relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full border border-line bg-gradient-to-br from-[#2a2a2a] to-[#171717] font-semibold tracking-wider text-gold", s, className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed URLs from private storage
        <img src={src} alt="" className="size-full object-cover" />
      ) : (
        <span aria-hidden>{initials}</span>
      )}
    </span>
  );
}
