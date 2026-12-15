"use client";
import { Flag, ImageIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAction } from "@/components/shared/use-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ModerationView } from "@/lib/dal/community";
import { deleteCommunityMessage, moderateCommunityMember, resolveCommunityReport, setCommunityOpen } from "@/server/community-actions";

export function ModerationPanel({ view, viewerId, isAdmin }: { view: ModerationView; viewerId: string; isAdmin: boolean }) {
  const router = useRouter();
  const { pending, run } = useAction();
  const go = (fn: () => ReturnType<typeof setCommunityOpen>) => run(fn, { onSuccess: () => router.refresh() });

  return (
    <div className="space-y-5">
      {isAdmin && (
        <section className="rounded-2xl border border-line bg-card p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Group chat</p>
              <p className="text-xs text-muted">{view.open ? "Open to clients who joined." : "Closed. Nobody can read or post."}</p>
            </div>
            <Button size="sm" variant={view.open ? "outline" : "primary"} disabled={pending} onClick={() => go(() => setCommunityOpen(!view.open))}>
              {view.open ? "Close chat" : "Open chat"}
            </Button>
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-line bg-card p-5">
        <p className="flex items-center gap-2 text-sm font-medium"><Flag className="size-4 text-gold" /> Reports {view.reports.length > 0 && <Badge tone="warning">{view.reports.length}</Badge>}</p>
        {view.reports.length === 0 ? <p className="mt-2 text-xs text-muted">No open reports.</p> : (
          <ul className="mt-3 space-y-3">
            {view.reports.map((r) => (
              <li key={r.id} className="rounded-xl border border-line bg-surface p-3 text-sm">
                <p className="text-xs text-muted"><span className="text-fg">{r.reporterName}</span> reported <span className="text-fg">{r.authorName}</span></p>
                <p className="mt-1.5 line-clamp-3">{r.hasPhoto && <ImageIcon className="mr-1 inline size-3.5 text-muted" />}{r.preview || "Photo"}</p>
                {r.reason && <p className="mt-1 text-xs text-muted">Reason: {r.reason}</p>}
                <div className="mt-2 flex gap-2">
                  <Button size="sm" variant="outline" disabled={pending} onClick={() => go(() => deleteCommunityMessage(r.messageId))}>Remove message</Button>
                  <Button size="sm" variant="ghost" disabled={pending} onClick={() => go(() => resolveCommunityReport(r.id))}>Dismiss</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-card p-5">
        <p className="text-sm font-medium">Members <span className="text-muted">· {view.members.filter((m) => !m.removedAt).length}</span></p>
        <ul className="mt-3 divide-y divide-line">
          {view.members.map((m) => (
            <li key={m.userId} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
              <span className={m.removedAt ? "text-muted line-through" : ""}>{m.displayName}</span>
              {m.isStaff && <Badge tone="gold">Mentor</Badge>}
              {m.mutedUntil && <Badge tone="warning">Muted</Badge>}
              {m.removedAt && <Badge tone="danger">Removed</Badge>}
              {m.userId !== viewerId && !m.isStaff && (
                <span className="ml-auto flex gap-1">
                  {m.removedAt ? (
                    <Button size="sm" variant="ghost" disabled={pending} onClick={() => go(() => moderateCommunityMember(m.userId, "restore"))}>Restore</Button>
                  ) : (
                    <>
                      <Button size="sm" variant="ghost" disabled={pending} onClick={() => go(() => moderateCommunityMember(m.userId, m.mutedUntil ? "unmute" : "mute"))}>
                        {m.mutedUntil ? "Unmute" : "Mute 24h"}
                      </Button>
                      <Button size="sm" variant="ghost" className="text-danger" disabled={pending}
                        onClick={() => { if (window.confirm(`Remove ${m.displayName} from the group chat? They won't be able to rejoin unless you restore them.`)) go(() => moderateCommunityMember(m.userId, "remove")); }}>
                        Remove
                      </Button>
                    </>
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
