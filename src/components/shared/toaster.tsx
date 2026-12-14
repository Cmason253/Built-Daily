"use client";
import { Toaster as Sonner } from "sonner";

export function Toaster() {
  return (
    <Sonner
      theme="dark"
      position="bottom-right"
      toastOptions={{
        classNames: {
          toast: "!bg-elevated !border !border-line !text-fg !rounded-xl",
          description: "!text-muted",
          actionButton: "!bg-gold !text-[#0d0d0d]",
        },
      }}
    />
  );
}
