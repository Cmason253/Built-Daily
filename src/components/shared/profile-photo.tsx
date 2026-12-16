"use client";

import { Camera, Trash2 } from "lucide-react";
import { useRef } from "react";
import { toast } from "sonner";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { removeAvatar, uploadAvatar } from "@/server/avatar-actions";
import { prepareAvatar } from "./prepare-photo";
import { useAction } from "./use-action";

/** Profile photo picker: square-cropped and stripped of location data in the browser, checked again on the server. */
export function ProfilePhoto({ initials, src, note }: { initials: string; src: string | null; note: string }) {
  const input = useRef<HTMLInputElement>(null);
  const { run, pending } = useAction();

  const pick = async (file: File | undefined) => {
    if (!file) return;
    let blob: Blob;
    try {
      blob = await prepareAvatar(file);
    } catch {
      toast.error("That photo couldn't be read. Try a JPEG or PNG.");
      return;
    }
    const form = new FormData();
    form.set("photo", new File([blob], "avatar.jpg", { type: "image/jpeg" }));
    run(() => uploadAvatar(form));
  };

  return (
    <div className="flex items-center gap-4">
      <Avatar initials={initials} src={src} size="lg" className="size-20 text-xl" />
      <div className="min-w-0 space-y-2">
        <p className="text-sm text-muted">{note}</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={pending} onClick={() => input.current?.click()}>
            <Camera className="size-4" /> {src ? "Change photo" : "Add photo"}
          </Button>
          {src && (
            <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(() => removeAvatar())}>
              <Trash2 className="size-4" /> Remove
            </Button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="sr-only"
          aria-label="Profile photo file"
          onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }}
        />
      </div>
    </div>
  );
}
