"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireViewer } from "@/lib/auth/viewer";
import { getNotifyStore } from "@/lib/notify/store";
import { getRepository } from "@/lib/repo";
import { rateLimit } from "@/lib/security/rate-limit";
import { sendPush } from "./notify";
import { failure, UserFacingError, type ActionResult } from "./shared";

/** Push subscriptions and email preference for the signed-in person (anyone: client, mentor, admin). */

const subSchema = z.object({
  endpoint: z.url().startsWith("https://").max(1000),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }),
});

const settingsPaths = () => {
  revalidatePath("/client/settings");
  revalidatePath("/mentor/settings");
};

export async function savePushSubscription(input: unknown): Promise<ActionResult> {
  try {
    const v = subSchema.parse(input);
    const viewer = await requireViewer();
    if (!rateLimit(`push-sub:${viewer.id}`, 20, 60 * 60_000).ok) throw new UserFacingError("Too many attempts. Try again later.");
    const ua = (await headers()).get("user-agent");
    await (await getNotifyStore()).saveSubscription(viewer.id, { endpoint: v.endpoint, p256dh: v.keys.p256dh, auth: v.keys.auth }, ua);
    await (await getRepository()).writeAudit({ actorId: viewer.id, action: "push.subscribed", entityType: "push_subscription", entityId: null, clientId: viewer.isClient ? viewer.id : null });
    return { ok: true, message: "Notifications on for this device." };
  } catch (e) {
    return failure(e, "push.subscribe");
  }
}

export async function removePushSubscription(endpoint: string): Promise<ActionResult> {
  try {
    const ep = z.string().max(1000).parse(endpoint);
    const viewer = await requireViewer();
    await (await getNotifyStore()).deleteSubscription(viewer.id, ep);
    return { ok: true, message: "Notifications off for this device." };
  } catch (e) {
    return failure(e, "push.unsubscribe");
  }
}

export async function sendTestPush(): Promise<ActionResult> {
  try {
    const viewer = await requireViewer();
    if (!rateLimit(`push-test:${viewer.id}`, 5, 10 * 60_000).ok) throw new UserFacingError("Give it a minute before testing again.");
    const n = await sendPush(viewer.id, { title: "BUILT DAILY", body: "Notifications are working on this device.", url: viewer.isClient ? "/client" : "/mentor" });
    if (!n) return { ok: false, error: "Couldn't reach this device. Turn notifications off and on again." };
    return { ok: true, message: "Test sent." };
  } catch (e) {
    return failure(e, "push.test");
  }
}

export async function setEmailUpdates(on: boolean): Promise<ActionResult> {
  try {
    const v = z.boolean().parse(on);
    const viewer = await requireViewer();
    await (await getNotifyStore()).setEmailUpdates(viewer.id, v);
    settingsPaths();
    return { ok: true, message: v ? "Update emails on." : "Update emails off." };
  } catch (e) {
    return failure(e, "notify.email_pref");
  }
}
