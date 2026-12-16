"use client";
import { Dialog as D } from "radix-ui";
import { X } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export function DialogContent({ className, children, side = "center", ...props }: React.ComponentProps<typeof D.Content> & { side?: "center" | "right" | "left" }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px]" />
      <D.Content
        className={cn(
          "fixed z-50 border border-line bg-surface shadow-2xl focus:outline-none",
          side === "center" && "left-1/2 top-1/2 max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto overflow-x-hidden overscroll-contain rounded-2xl p-6 animate-fade-up",
          side === "right" && "inset-y-0 right-0 w-[88%] max-w-sm p-6 pt-[calc(env(safe-area-inset-top)+1.5rem)]",
          side === "left" && "inset-y-0 left-0 w-[80%] max-w-xs p-5 pt-[calc(env(safe-area-inset-top)+1.25rem)]",
          className,
        )}
        {...props}
      >
        {children}
        <D.Close className={cn("absolute right-4 top-4 rounded-md p-1 text-muted hover:text-fg", side && side !== "center" && "top-[calc(env(safe-area-inset-top)+1rem)]")} aria-label="Close">
          <X className="size-4" />
        </D.Close>
      </D.Content>
    </D.Portal>
  );
}

export function DialogTitle({ className, ...props }: React.ComponentProps<typeof D.Title>) {
  return <D.Title className={cn("display text-lg", className)} {...props} />;
}

export function DialogDescription({ className, ...props }: React.ComponentProps<typeof D.Description>) {
  return <D.Description className={cn("mt-1 text-sm text-muted", className)} {...props} />;
}
