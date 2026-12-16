"use client";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { FoodRole, SwapOption } from "@/lib/domain/nutrition";
import { cn } from "@/lib/utils";

const GROUP_LABEL: Record<FoodRole, string> = { protein: "protein", carb: "carb", fat: "fat", fixed: "vegetable" };

/**
 * Pick a replacement food. Each option shows the portion it would get once the day re-balances.
 * `clientMode` lists only options that keep the plan on target; the mentor sees all, with a warning.
 */
export function SwapPicker({ open, title, role, options, clientMode = false, pending = false, onClose, onPick }: {
  open: boolean; title: string; role: FoodRole | null; options: SwapOption[]; clientMode?: boolean; pending?: boolean;
  onClose: () => void; onPick: (food: string) => void;
}) {
  const shown = clientMode ? options.filter((o) => o.onTarget || o.current || o.original) : options;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md" data-testid="swap-dialog">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          {clientMode
            ? `Every option here keeps you on your calories and macros. Amounts across your day adjust to match.`
            : `Pick another ${role ? GROUP_LABEL[role] : "food"}. Portions across the day re-balance so calories and macros stay on target.`}
        </DialogDescription>
        <ul className="mt-4 max-h-[60vh] space-y-1 overflow-y-auto" role="listbox" aria-label="Foods">
          {shown.map((o) => (
            <li key={o.food}>
              <button type="button" role="option" aria-selected={o.current} disabled={o.current || pending} onClick={() => onPick(o.food)}
                className={cn("flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left text-sm", o.current ? "border-gold bg-gold-soft text-gold" : "border-line bg-surface hover:border-line-strong")}>
                <span className="min-w-0">
                  <span className="block">{o.name}</span>
                  <span className="block text-[0.7rem] text-muted">
                    {o.display}
                    {o.allergens.length > 0 && ` · ${o.allergens.join(", ")}`}
                    {!o.onTarget && !clientMode && <span className="text-warning"> · off target</span>}
                  </span>
                </span>
                <span className="shrink-0 text-[0.65rem] uppercase tracking-wide text-muted">{o.current ? "current" : o.original ? "original" : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
