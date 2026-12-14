import { FlaskConical } from "lucide-react";

export function DemoBanner() {
  return (
    <div className="flex items-center justify-center gap-2 border-b border-gold/20 bg-gold-soft px-4 py-1.5 text-center text-[0.7rem] text-gold">
      <FlaskConical className="size-3.5 shrink-0" />
      <span>Demo mode · fictional clients · changes reset when the server restarts · no messages leave the app</span>
    </div>
  );
}
