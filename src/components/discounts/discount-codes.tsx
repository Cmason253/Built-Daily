"use client";

import { Plus, TicketPercent, Trash2 } from "lucide-react";
import { useState } from "react";
import { useAction } from "@/components/shared/use-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, NativeSelect } from "@/components/ui/input";
import { describeDiscount, discountScope, discountState, type DiscountCode, type DiscountKind } from "@/lib/domain/discounts";
import { formatDateKey } from "@/lib/domain/dates";
import { createDiscountCode, deleteDiscountCode, setDiscountActive } from "@/server/discount-actions";

const STATE = {
  active: { label: "Active", tone: "success" },
  off: { label: "Off", tone: "neutral" },
  expired: { label: "Expired", tone: "warning" },
  used_up: { label: "Used up", tone: "warning" },
} as const;

function CodeRow({ d, now }: { d: DiscountCode; now: Date }) {
  const { pending, run } = useAction();
  const [confirming, setConfirming] = useState(false);
  const state = discountState(d, now);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3" data-testid="discount-code">
      <span className="tabular rounded-md border border-gold/30 bg-gold-soft px-2 py-0.5 text-sm font-semibold tracking-wider text-gold">{d.code}</span>
      <span className="text-sm">{describeDiscount(d)}</span>
      <Badge tone={STATE[state].tone}>{STATE[state].label}</Badge>
      <span className="text-xs text-muted">
        Used {d.timesRedeemed}{d.maxRedemptions ? ` of ${d.maxRedemptions}` : ""} time{(d.maxRedemptions ?? d.timesRedeemed) === 1 ? "" : "s"}
        {d.expiresOn ? ` · Ends ${formatDateKey(d.expiresOn)}` : ""}
      </span>
      <span className="ml-auto flex items-center gap-1.5">
        {confirming ? (
          <>
            <span className="text-xs text-muted">Delete {d.code}?</span>
            <Button size="sm" variant="danger" disabled={pending} onClick={() => run(() => deleteDiscountCode({ id: d.id }))}>{pending ? "Deleting…" : "Delete"}</Button>
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => setConfirming(false)}>Cancel</Button>
          </>
        ) : (
          <>
            <Button size="sm" variant={d.active ? "ghost" : "outline"} disabled={pending} aria-label={d.active ? `Turn off ${d.code}` : `Turn on ${d.code}`}
              onClick={() => run(() => setDiscountActive({ id: d.id, active: !d.active }))}>
              {d.active ? "Turn off" : "Turn on"}
            </Button>
            <Button size="sm" variant="ghost" disabled={pending} aria-label={`Delete ${d.code}`} onClick={() => setConfirming(true)}><Trash2 /></Button>
          </>
        )}
      </span>
    </li>
  );
}

export function DiscountCodes({ codes, mode, now }: { codes: DiscountCode[]; mode: "stripe-live" | "stripe-test" | "demo"; now: string }) {
  const [code, setCode] = useState("");
  const [kind, setKind] = useState<DiscountKind>("percent");
  const [value, setValue] = useState("");
  const [maxRedemptions, setMax] = useState("");
  const [expiresOn, setExpires] = useState("");
  const { pending, run } = useAction();
  const today = new Date(now).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  return (
    <div>
      <p className="text-sm text-muted">
        Applicants type the code on the Stripe payment page and see the new price before they pay.
        {mode === "stripe-test" && <span className="text-warning"> Stripe is in test mode: these codes only work on test payments.</span>}
        {mode === "demo" && <span className="text-warning"> Demo mode: codes are saved for this session only.</span>}
      </p>
      <form className="mt-4 grid gap-3 rounded-xl border border-line bg-surface p-4 sm:grid-cols-2" data-testid="discount-form"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => createDiscountCode({ code, kind, value: value as unknown as number, maxRedemptions, expiresOn }), {
            onSuccess: () => { setCode(""); setValue(""); setMax(""); setExpires(""); },
          });
        }}>
        <div className="space-y-1.5">
          <Label htmlFor="discount-code">Code</Label>
          <Input id="discount-code" value={code} required minLength={3} maxLength={24} autoComplete="off" placeholder="NEWYEAR200"
            className="tabular uppercase tracking-wider" onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, ""))} />
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2">
          <div className="space-y-1.5">
            <Label htmlFor="discount-kind">Type</Label>
            <NativeSelect id="discount-kind" value={kind} onChange={(e) => setKind(e.target.value as DiscountKind)}>
              <option value="percent">Percent off</option>
              <option value="amount">Dollars off</option>
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="discount-value">{kind === "percent" ? "Percent" : "Dollars"}</Label>
            <Input id="discount-value" type="number" inputMode="numeric" required min={1} max={kind === "percent" ? 100 : 10000} step={1} value={value}
              placeholder={kind === "percent" ? "20" : "200"} onChange={(e) => setValue(e.target.value)} className="tabular" />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="discount-max">Max uses <span className="text-subtle">(optional)</span></Label>
          <Input id="discount-max" type="number" inputMode="numeric" min={1} max={10000} step={1} value={maxRedemptions} placeholder="Unlimited" onChange={(e) => setMax(e.target.value)} className="tabular" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="discount-expires">Last day it works <span className="text-subtle">(optional)</span></Label>
          <Input id="discount-expires" type="date" min={today} value={expiresOn} onChange={(e) => setExpires(e.target.value)} className="tabular" />
        </div>
        <p className="text-xs text-muted sm:col-span-2">{discountScope(kind)}</p>
        <div className="flex justify-end sm:col-span-2">
          <Button type="submit" variant="primary" disabled={pending}><Plus /> {pending ? "Creating…" : "Create code"}</Button>
        </div>
      </form>
      {codes.length === 0 ? (
        <p className="mt-4 flex items-center gap-2 text-sm text-muted"><TicketPercent className="size-4 text-gold" aria-hidden /> No codes yet.</p>
      ) : (
        <ul className="mt-2 divide-y divide-line" aria-label="Discount codes">
          {codes.map((d) => <CodeRow key={d.id} d={d} now={new Date(now)} />)}
        </ul>
      )}
    </div>
  );
}
