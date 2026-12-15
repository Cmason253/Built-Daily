import { z } from "zod";
import { getViewer } from "@/lib/auth/viewer";
import { communityAccess } from "@/lib/dal/community";

export const runtime = "nodejs";

/** Serves a group chat photo to current members (and staff) only. Never public, never shared caches. */
export async function GET(_req: Request, ctx: { params: Promise<{ messageId: string }> }) {
  const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "private, no-store" } });
  const id = z.uuid().safeParse((await ctx.params).messageId);
  if (!id.success) return notFound();
  const viewer = await getViewer();
  if (!viewer) return notFound();
  const access = await communityAccess(viewer);
  if (!access.canRead) return notFound();
  const msg = await access.store.getMessage(id.data);
  if (!msg?.photoPath) return notFound();
  const bytes = await access.store.readPhoto(msg.photoPath);
  if (!bytes) return notFound();
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, max-age=86400, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    },
  });
}
