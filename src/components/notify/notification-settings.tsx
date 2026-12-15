"use client";
import { Bell, BellOff, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useAction } from "@/components/shared/use-action";
import { removePushSubscription, savePushSubscription, sendTestPush, setEmailUpdates } from "@/server/notify-actions";

type PushState = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function detect(): Promise<{ state: PushState; endpoint: string | null }> {
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return Promise.resolve({ state: isIos && !standalone ? "ios-install" : "unsupported", endpoint: null });
  }
  if (Notification.permission === "denied") return Promise.resolve({ state: "denied", endpoint: null });
  return navigator.serviceWorker
    .getRegistration("/")
    .then((reg) => reg?.pushManager.getSubscription() ?? null)
    .then((sub) => ({ state: sub ? "on" : "off", endpoint: sub?.endpoint ?? null }) as const);
}

export function NotificationSettings({ vapidPublicKey, emailUpdates }: { vapidPublicKey: string | null; emailUpdates: boolean }) {
  const { pending, run } = useAction();
  const [push, setPush] = useState<{ state: PushState; endpoint: string | null }>({ state: "loading", endpoint: null });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    detect().then((d) => live && setPush(d)).catch(() => live && setPush({ state: "unsupported", endpoint: null }));
    return () => {
      live = false;
    };
  }, []);

  const turnOn = async () => {
    if (!vapidPublicKey) return;
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setPush({ state: permission === "denied" ? "denied" : "off", endpoint: null });
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) }));
      const json = sub.toJSON();
      run(() => savePushSubscription({ endpoint: json.endpoint, keys: json.keys }), { onSuccess: () => setPush({ state: "on", endpoint: sub.endpoint }) });
    } catch {
      setPush((p) => ({ ...p, state: "off" }));
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      const endpoint = sub?.endpoint ?? push.endpoint;
      await sub?.unsubscribe();
      if (endpoint) run(() => removePushSubscription(endpoint));
      setPush({ state: "off", endpoint: null });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="text-sm font-medium">Push notifications on this device</p>
        <p className="text-xs text-muted">New messages and updates pop up on your phone or computer, even when the app is closed. Turn it on separately on each device.</p>
        {push.state === "loading" && <p className="text-xs text-muted">Checking this device…</p>}
        {push.state === "on" && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => sendTestPush())}><Send />Send a test</Button>
            <Button size="sm" variant="ghost" disabled={busy || pending} onClick={turnOff}><BellOff />Turn off on this device</Button>
          </div>
        )}
        {push.state === "off" && (
          vapidPublicKey ? (
            <Button size="sm" variant="primary" disabled={busy || pending} onClick={turnOn}><Bell />{busy ? "Turning on…" : "Turn on notifications"}</Button>
          ) : (
            <p className="text-xs text-warning">Push isn&apos;t set up on the server yet.</p>
          )
        )}
        {push.state === "denied" && <p className="text-xs text-warning">Notifications are blocked for this site. Allow them in your browser or phone settings, then come back here.</p>}
        {push.state === "ios-install" && (
          <p className="text-xs text-muted">On iPhone: tap the Share button, choose <strong>Add to Home Screen</strong>, then open BUILT DAILY from your home screen and turn notifications on here.</p>
        )}
        {push.state === "unsupported" && <p className="text-xs text-muted">This browser doesn&apos;t support push notifications.</p>}
      </div>

      <label className="flex items-start gap-3">
        <Checkbox checked={emailUpdates} disabled={pending} onCheckedChange={(v) => run(() => setEmailUpdates(v === true))} aria-label="Update emails" className="mt-0.5" />
        <span>
          <span className="block text-sm font-medium">Update emails</span>
          <span className="block text-xs text-muted">A short email when you get a new message or there&apos;s an update for you. It never includes the message itself.</span>
        </span>
      </label>
    </div>
  );
}
