import { z } from "zod";
import { getViewer } from "@/lib/auth/viewer";
import { getAvatarStore } from "@/lib/avatar/store";
import { canViewAvatar } from "@/lib/dal/avatar";

export const runtime = "nodejs";

/** Serves a profile photo to signed-in people allowed to see it. Never public, never shared caches. */
export async function GET(_req: Request, ctx: { params: Promise<{ userId: string }> }) {
  const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "private, no-store" } });
  const id = z.uuid().safeParse((await ctx.params).userId);
  if (!id.success) return notFound();
  const viewer = await getViewer();
  if (!viewer || !(await canViewAvatar(viewer, id.data))) return notFound();
  const bytes = await (await getAvatarStore()).read(id.data);
  if (!bytes) return notFound();
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "image/jpeg",
      // URLs carry ?v=<file id>, so a new photo gets a new URL.
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    },
  });
}
