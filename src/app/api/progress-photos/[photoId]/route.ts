import { z } from "zod";
import { getViewer } from "@/lib/auth/viewer";
import { getBodyStore } from "@/lib/body/store";
import { canCoachClient } from "@/lib/dal/access";
import { getRepository } from "@/lib/repo";

export const runtime = "nodejs";

/**
 * Serves a progress photo to its owner, or to their mentor/admin only while the client shares it.
 * Never public and never stored in shared caches. Everything else is "not found".
 */
export async function GET(_req: Request, ctx: { params: Promise<{ photoId: string }> }) {
  const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "private, no-store" } });
  const id = z.uuid().safeParse((await ctx.params).photoId);
  if (!id.success) return notFound();
  const viewer = await getViewer();
  if (!viewer) return notFound();
  const store = await getBodyStore();
  const photo = await store.getPhoto(id.data);
  if (!photo) return notFound();
  const isOwner = viewer.id === photo.clientId;
  if (!isOwner && !(photo.sharedWithMentor && (await canCoachClient(viewer, photo.clientId, await getRepository())))) return notFound();
  const bytes = await store.readPhoto(photo.storagePath);
  if (!bytes) return notFound();
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    },
  });
}
