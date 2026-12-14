"use client";
import { DropdownMenu as D } from "radix-ui";
import * as React from "react";
import { cn } from "@/lib/utils";

export const DropdownMenu = D.Root;
export const DropdownMenuTrigger = D.Trigger;
export const DropdownMenuGroup = D.Group;

export function DropdownMenuContent({ className, sideOffset = 6, ...props }: React.ComponentProps<typeof D.Content>) {
  return (
    <D.Portal>
      <D.Content sideOffset={sideOffset} className={cn("z-50 min-w-[190px] rounded-xl border border-line bg-elevated p-1 shadow-2xl shadow-black/60 animate-fade-up", className)} {...props} />
    </D.Portal>
  );
}

export function DropdownMenuItem({ className, ...props }: React.ComponentProps<typeof D.Item>) {
  return <D.Item className={cn("flex cursor-pointer select-none items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-fg outline-none data-[highlighted]:bg-[#2c2c2c] data-[disabled]:opacity-50 [&_svg]:size-4 [&_svg]:text-muted", className)} {...props} />;
}

export function DropdownMenuLabel({ className, ...props }: React.ComponentProps<typeof D.Label>) {
  return <D.Label className={cn("px-2.5 pb-1 pt-2 eyebrow !text-[0.6rem]", className)} {...props} />;
}

export function DropdownMenuSeparator({ className, ...props }: React.ComponentProps<typeof D.Separator>) {
  return <D.Separator className={cn("my-1 h-px bg-line", className)} {...props} />;
}
