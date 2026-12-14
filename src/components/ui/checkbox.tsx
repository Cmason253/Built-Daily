"use client";
import { Checkbox as C } from "radix-ui";
import { Check } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

export function Checkbox({ className, ...props }: React.ComponentProps<typeof C.Root>) {
  return (
    <C.Root className={cn("grid size-5 shrink-0 place-items-center rounded-md border border-line-strong bg-surface transition-colors data-[state=checked]:border-gold data-[state=checked]:bg-gold cursor-pointer", className)} {...props}>
      <C.Indicator>
        <Check className="size-3.5 text-[#0d0d0d]" strokeWidth={3} />
      </C.Indicator>
    </C.Root>
  );
}
