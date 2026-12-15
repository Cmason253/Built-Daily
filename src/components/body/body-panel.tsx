"use client";
/* eslint-disable @next/next/no-img-element -- progress photos are private, per-user authorised responses; the next/image optimiser would cache them outside that check. */
import { Eye, EyeOff, ImagePlus, Star, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { preparePhoto } from "@/components/shared/prepare-photo";
import { useAction } from "@/components/shared/use-action";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input, Label } from "@/components/ui/input";
import type { BodyView } from "@/lib/dal/body";
import { formatHeight, formatWeight, PROGRESS_PHOTO_CONSENT_TEXT, type ProgressPhoto } from "@/lib/domain/body";
import { formatDateKey } from "@/lib/domain/dates";
import { cn } from "@/lib/utils";
import { deleteProgressPhoto, deleteWeighIn, saveBodyStats, updateProgressPhoto, uploadProgressPhoto } from "@/server/body-actions";

const photoSrc = (p: ProgressPhoto) => `/api/progress-photos/${p.id}`;
const fmtDate = (k: string) => formatDateKey(k, { month: "short", day: "numeric", year: "numeric" });

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <p className="text-[0.6rem] uppercase tracking-[0.16em] text-muted">{label}</p>
      <p className="display tabular mt-1 text-lg">{value}</p>
      {sub && <p className="text-[0.65rem] text-subtle">{sub}</p>}
    </div>
  );
}

export function BodyStatsRow({ body }: { body: BodyView }) {
  const w = body.weight;
  const change = w && w.start.id !== w.current.id ? `${w.changeLb > 0 ? "+" : ""}${w.changeLb} lb since ${fmtDate(w.start.measuredOn)}` : undefined;
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <Stat label="Age" value={body.age === null ? "—" : String(body.age)} />
      <Stat label="Height" value={body.stats.heightIn === null ? "—" : formatHeight(body.stats.heightIn)} />
      {body.weightEnabled ? (
        <>
          <Stat label="Starting weight" value={w ? formatWeight(w.start.weightLb) : "—"} sub={w ? fmtDate(w.start.measuredOn) : undefined} />
          <Stat label="Current weight" value={w ? formatWeight(w.current.weightLb) : "—"} sub={change ?? (w ? fmtDate(w.current.measuredOn) : undefined)} />
        </>
      ) : (
        <div className="col-span-2 rounded-xl border border-line bg-surface p-3 text-xs text-muted">Weight tracking is turned off.</div>
      )}
    </div>
  );
}

export function BeforeCurrent({ body, emptyText }: { body: BodyView; emptyText: string }) {
  if (!body.before) return <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">{emptyText}</p>;
  const slot = (label: string, p: ProgressPhoto | null) => (
    <figure className="space-y-1.5">
      <figcaption className="flex items-baseline justify-between text-xs"><span className="eyebrow">{label}</span>{p && <span className="text-subtle">{fmtDate(p.takenOn)}</span>}</figcaption>
      {p ? (
        <img src={photoSrc(p)} alt={`${label} photo, ${fmtDate(p.takenOn)}`} loading="lazy" className="aspect-[3/4] w-full rounded-xl border border-line bg-surface object-cover" />
      ) : (
        <div className="grid aspect-[3/4] place-items-center rounded-xl border border-dashed border-line px-4 text-center text-xs text-muted">Add a newer photo to compare.</div>
      )}
    </figure>
  );
  return <div className="grid grid-cols-2 gap-3">{slot("Before", body.before)}{slot("Current", body.current)}</div>;
}

/** The client's own editable panel: stats form, weigh-ins, photo upload and management. */
export function BodyPanel({ body, hasPhotoConsent }: { body: BodyView; hasPhotoConsent: boolean }) {
  const { pending, run } = useAction();
  const s = body.stats;
  const ft = s.heightIn === null ? "" : String(Math.floor(s.heightIn / 12));
  const inch = s.heightIn === null ? "" : String(Math.round((s.heightIn % 12) * 2) / 2);
  return (
    <div className="space-y-6">
      <BodyStatsRow body={body} />

      <form
        className="space-y-3 rounded-xl border border-line bg-surface p-4"
        action={(f) => {
          const g = (k: string) => String(f.get(k) ?? "");
          run(() => saveBodyStats({ birthDate: g("birthDate"), heightFt: g("heightFt"), heightIn: g("heightIn"), weightLb: g("weightLb") }), {
            onSuccess: () => { const el = document.getElementById("weightLb") as HTMLInputElement | null; if (el) el.value = ""; },
          });
        }}
      >
        <p className="text-sm font-medium">Update your stats</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="birthDate">Date of birth</Label>
            <Input id="birthDate" name="birthDate" type="date" defaultValue={s.birthDate ?? ""} max={body.today} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="heightFt">Height</Label>
            <div className="flex items-center gap-2">
              <Input id="heightFt" name="heightFt" type="number" inputMode="numeric" min={3} max={7} defaultValue={ft} aria-label="Height, feet" className="w-16" />
              <span className="text-xs text-muted">ft</span>
              <Input id="heightIn" name="heightIn" type="number" inputMode="decimal" min={0} max={11.5} step={0.5} defaultValue={inch} aria-label="Height, inches" className="w-16" />
              <span className="text-xs text-muted">in</span>
            </div>
          </div>
          {body.weightEnabled && (
            <div className="space-y-1.5">
              <Label htmlFor="weightLb">Today&apos;s weight (lb)</Label>
              <Input id="weightLb" name="weightLb" type="number" inputMode="decimal" min={60} max={700} step={0.1} placeholder="Optional" />
            </div>
          )}
        </div>
        <Button type="submit" size="sm" disabled={pending}>Save</Button>
      </form>

      {body.weightEnabled && body.weighIns.length > 0 && (
        <details className="rounded-xl border border-line bg-surface p-4 text-sm">
          <summary className="cursor-pointer font-medium">Weigh-ins ({body.weighIns.length})</summary>
          <ul className="mt-3 divide-y divide-line">
            {[...body.weighIns].reverse().map((w) => (
              <li key={w.id} className="flex items-center justify-between py-2">
                <span>{fmtDate(w.measuredOn)}</span>
                <span className="flex items-center gap-3">
                  <span className="tabular">{formatWeight(w.weightLb)}</span>
                  <button type="button" aria-label={`Delete weigh-in from ${fmtDate(w.measuredOn)}`} disabled={pending}
                    onClick={() => run(() => deleteWeighIn({ id: w.id }))} className="text-subtle hover:text-error"><Trash2 className="size-4" /></button>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <section className="space-y-3">
        <div>
          <h3 className="display text-sm">Before &amp; current photos</h3>
          <p className="mt-1 text-xs text-muted">Optional and private. Location data is removed from every photo.</p>
        </div>
        <BeforeCurrent body={body} emptyText="Add a starting photo to see your before and current side by side." />
        <PhotoUploader body={body} hasPhotoConsent={hasPhotoConsent} />
        {body.photos.length > 0 && <PhotoGrid photos={body.photos} beforeId={body.before?.id ?? null} />}
      </section>
    </div>
  );
}

function PhotoUploader({ body, hasPhotoConsent }: { body: BodyView; hasPhotoConsent: boolean }) {
  const { pending, run } = useAction();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [shared, setShared] = useState(true);
  const [isBefore, setIsBefore] = useState(body.photos.length === 0);
  const [consent, setConsent] = useState(hasPhotoConsent);
  const [busy, setBusy] = useState(false);
  const [takenOn, setTakenOn] = useState(body.today);

  const submit = async () => {
    if (!file) return;
    setBusy(true);
    let blob: Blob;
    try {
      blob = await preparePhoto(file);
    } catch {
      setBusy(false);
      toast.error("That photo couldn't be read. Try a JPEG or a screenshot of it.");
      return;
    }
    setBusy(false);
    const f = new FormData();
    f.set("photo", new File([blob], "photo.jpg", { type: "image/jpeg" }));
    f.set("takenOn", takenOn);
    f.set("shared", String(shared));
    f.set("isBefore", String(isBefore));
    f.set("consent", String(consent));
    run(() => uploadProgressPhoto(f), {
      onSuccess: () => { setFile(null); setIsBefore(false); if (input.current) input.current.value = ""; },
    });
  };

  return (
    <div className="space-y-3 rounded-xl border border-line bg-surface p-4">
      <input ref={input} type="file" accept="image/*" className="sr-only" id="progress-photo" aria-label="Choose a progress photo"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      <label htmlFor="progress-photo" className="flex cursor-pointer items-center gap-2 text-sm font-medium text-gold hover:underline">
        <ImagePlus className="size-4" />{file ? file.name : "Choose a photo"}
      </label>
      {file && (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="takenOn">Date taken</Label>
            <Input id="takenOn" type="date" value={takenOn} max={body.today} onChange={(e) => setTakenOn(e.target.value)} className="max-w-48" />
          </div>
          <label className="flex items-start gap-3 text-sm">
            <Checkbox checked={isBefore} onCheckedChange={(v) => setIsBefore(v === true)} aria-label="This is my before photo" className="mt-0.5" />
            <span>This is my <strong>before</strong> photo</span>
          </label>
          <label className="flex items-start gap-3 text-sm">
            <Checkbox checked={shared} onCheckedChange={(v) => setShared(v === true)} aria-label="Share with my mentor" className="mt-0.5" />
            <span>Share with my mentor</span>
          </label>
          {!hasPhotoConsent && (
            <label className="flex items-start gap-3 text-xs text-muted">
              <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} aria-label="I agree to how progress photos are stored" className="mt-0.5" />
              <span>{PROGRESS_PHOTO_CONSENT_TEXT}</span>
            </label>
          )}
          <Button type="button" size="sm" onClick={submit} disabled={pending || busy || !consent}>{pending || busy ? "Uploading…" : "Upload photo"}</Button>
        </>
      )}
    </div>
  );
}

function PhotoGrid({ photos, beforeId }: { photos: ProgressPhoto[]; beforeId: string | null }) {
  const { pending, run } = useAction();
  return (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label="All progress photos">
      {[...photos].reverse().map((p) => (
        <li key={p.id} className="space-y-1">
          <div className="relative">
            <img src={photoSrc(p)} alt={`Progress photo, ${fmtDate(p.takenOn)}`} loading="lazy" className="aspect-[3/4] w-full rounded-lg border border-line bg-card object-cover" />
            {p.id === beforeId && <span className="absolute left-1 top-1 rounded bg-black/70 px-1.5 py-0.5 text-[0.6rem] font-semibold text-gold">BEFORE</span>}
          </div>
          <p className="text-[0.65rem] text-subtle">{fmtDate(p.takenOn)}</p>
          <div className="flex items-center gap-2 text-subtle">
            <button type="button" disabled={pending} aria-label={p.sharedWithMentor ? "Stop sharing with mentor" : "Share with mentor"}
              title={p.sharedWithMentor ? "Shared with your mentor" : "Private to you"}
              onClick={() => run(() => updateProgressPhoto({ id: p.id, shared: !p.sharedWithMentor }))}
              className={cn("hover:text-fg", p.sharedWithMentor && "text-gold")}>
              {p.sharedWithMentor ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
            </button>
            {p.id !== beforeId && (
              <button type="button" disabled={pending} aria-label="Set as before photo" title="Set as before photo"
                onClick={() => run(() => updateProgressPhoto({ id: p.id, isBefore: true }))} className="hover:text-fg"><Star className="size-4" /></button>
            )}
            <button type="button" disabled={pending} aria-label="Delete photo" title="Delete photo"
              onClick={() => { if (confirm("Delete this photo permanently?")) run(() => deleteProgressPhoto({ id: p.id })); }}
              className="hover:text-error"><Trash2 className="size-4" /></button>
          </div>
        </li>
      ))}
    </ul>
  );
}
