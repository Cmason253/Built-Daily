import "server-only";
import { randomUUID } from "node:crypto";
import { dataMode, getNow } from "../config/env";
import { DEMO_IDS } from "../demo/seed";
import { createSupabaseServerClient } from "../supabase/server";
import type { BodyStats, ProgressPhoto, WeighIn } from "../domain/body";
import { addDays, toDateKey, type DateKey } from "../domain/dates";

/**
 * Body stats, weigh-ins and progress photos. The Supabase implementation runs as the signed-in user,
 * so RLS (migrations 3, 7, 22) is the final word: the client owns everything; their mentor reads
 * stats and weigh-ins, and only photos the client shared. The demo implementation is filtered by the
 * DAL (src/lib/dal/body.ts), which checks access before calling any of this.
 */
export interface BodyStore {
  getStats(clientId: string): Promise<BodyStats>;
  saveStats(clientId: string, stats: BodyStats): Promise<void>;
  listWeighIns(clientId: string): Promise<WeighIn[]>;
  /** One weigh-in per day: logging again the same day replaces it. */
  logWeight(clientId: string, on: DateKey, weightLb: number): Promise<void>;
  deleteWeighIn(clientId: string, id: string): Promise<void>;
  listPhotos(clientId: string): Promise<ProgressPhoto[]>;
  getPhoto(id: string): Promise<(ProgressPhoto & { clientId: string }) | null>;
  addPhoto(clientId: string, input: { takenOn: DateKey; isBefore: boolean; shared: boolean; bytes: Uint8Array }): Promise<string>;
  updatePhoto(clientId: string, id: string, patch: { isBefore?: boolean; shared?: boolean }): Promise<void>;
  deletePhoto(clientId: string, id: string): Promise<void>;
  readPhoto(path: string): Promise<Uint8Array | null>;
}

export class BodyUserError extends Error {}

export async function getBodyStore(): Promise<BodyStore> {
  return dataMode() === "supabase" ? supabaseBodyStore() : demoBodyStore();
}

/* ---------------------------------- demo ---------------------------------- */

interface DemoBody {
  stats: Map<string, BodyStats>;
  weighIns: Map<string, WeighIn[]>;
  photos: (ProgressPhoto & { clientId: string })[];
  bytes: Map<string, Uint8Array>;
}
const g = globalThis as unknown as { __bdBody?: DemoBody };
function demo(): DemoBody {
  g.__bdBody ??= seedDemoBody();
  return g.__bdBody;
}

/** Fictional starting stats for the demo clients (no photos). */
function seedDemoBody(): DemoBody {
  // Demo clients live in Pacific time: date the sample weigh-ins by their calendar, not UTC.
  const today = toDateKey(getNow(), "America/Los_Angeles");
  const back = (days: number) => addDays(today, -days);
  const rows: [string, string, number, number[]][] = [
    [DEMO_IDS.marcus, "1987-03-14", 71, [214, 211.5, 209]],
    [DEMO_IDS.danielle, "1990-08-02", 65, [162, 160]],
    [DEMO_IDS.james, "1983-11-21", 73, [236, 235]],
    [DEMO_IDS.priya, "1992-05-09", 63, []],
    [DEMO_IDS.tom, "1979-01-30", 70, [198, 194, 191, 188]],
  ];
  const stats = new Map<string, BodyStats>();
  const weighIns = new Map<string, WeighIn[]>();
  for (const [id, birthDate, heightIn, weights] of rows) {
    stats.set(id, { birthDate, heightIn });
    weighIns.set(id, weights.map((w, i) => ({ id: randomUUID(), measuredOn: back((weights.length - 1 - i) * 14), weightLb: w })));
  }
  return { stats, weighIns, photos: [], bytes: new Map() };
}

function demoBodyStore(): BodyStore {
  const d = demo();
  const own = (clientId: string, id: string) => {
    const p = d.photos.find((x) => x.id === id && x.clientId === clientId);
    if (!p) throw new BodyUserError("That photo no longer exists.");
    return p;
  };
  const clearBefore = (clientId: string) => d.photos.forEach((p) => { if (p.clientId === clientId) p.isBefore = false; });
  return {
    async getStats(clientId) { return d.stats.get(clientId) ?? { birthDate: null, heightIn: null }; },
    async saveStats(clientId, stats) { d.stats.set(clientId, { ...stats }); },
    async listWeighIns(clientId) { return [...(d.weighIns.get(clientId) ?? [])]; },
    async logWeight(clientId, on, weightLb) {
      const list = (d.weighIns.get(clientId) ?? []).filter((w) => w.measuredOn !== on);
      list.push({ id: randomUUID(), measuredOn: on, weightLb });
      d.weighIns.set(clientId, list);
    },
    async deleteWeighIn(clientId, id) { d.weighIns.set(clientId, (d.weighIns.get(clientId) ?? []).filter((w) => w.id !== id)); },
    async listPhotos(clientId) { return d.photos.filter((p) => p.clientId === clientId).map(({ clientId: _c, ...p }) => { void _c; return p; }); },
    async getPhoto(id) { return d.photos.find((p) => p.id === id) ?? null; },
    async addPhoto(clientId, input) {
      const id = randomUUID();
      const storagePath = `${clientId}/${id}.jpg`;
      if (input.isBefore) clearBefore(clientId);
      d.bytes.set(storagePath, input.bytes);
      d.photos.push({ id, clientId, storagePath, takenOn: input.takenOn, isBefore: input.isBefore, sharedWithMentor: input.shared, createdAt: new Date().toISOString() });
      return id;
    },
    async updatePhoto(clientId, id, patch) {
      const p = own(clientId, id);
      if (patch.isBefore) clearBefore(clientId);
      if (patch.isBefore !== undefined) p.isBefore = patch.isBefore;
      if (patch.shared !== undefined) p.sharedWithMentor = patch.shared;
    },
    async deletePhoto(clientId, id) {
      const p = own(clientId, id);
      d.bytes.delete(p.storagePath);
      d.photos = d.photos.filter((x) => x.id !== id);
    },
    async readPhoto(path) { return d.bytes.get(path) ?? null; },
  };
}

/* -------------------------------- supabase -------------------------------- */

const BUCKET = "progress-photos";
type PhotoRow = { id: string; client_id: string; storage_path: string; taken_on: string; is_before: boolean; shared_with_mentor: boolean; created_at: string };
const toPhoto = (r: PhotoRow) => ({
  id: r.id, clientId: r.client_id, storagePath: r.storage_path, takenOn: r.taken_on,
  isBefore: r.is_before, sharedWithMentor: r.shared_with_mentor, createdAt: r.created_at,
});
const PHOTO_COLS = "id, client_id, storage_path, taken_on, is_before, shared_with_mentor, created_at";

async function supabaseBodyStore(): Promise<BodyStore> {
  const sb = await createSupabaseServerClient();
  const check = <T>(r: { data: T; error: { message: string } | null }, what: string): T => {
    if (r.error) throw new Error(`body store: ${what} failed`); // never include row data
    return r.data;
  };
  const clearBefore = async (clientId: string) =>
    check(await sb.from("progress_photos").update({ is_before: false }).eq("client_id", clientId).eq("is_before", true), "clear before");
  return {
    async getStats(clientId) {
      const r = check(await sb.from("client_body_stats").select("birth_date, height_in").eq("client_id", clientId).maybeSingle(), "get stats");
      return { birthDate: r?.birth_date ?? null, heightIn: r?.height_in === null || r?.height_in === undefined ? null : Number(r.height_in) };
    },
    async saveStats(clientId, stats) {
      check(await sb.from("client_body_stats").upsert({ client_id: clientId, birth_date: stats.birthDate, height_in: stats.heightIn }), "save stats");
    },
    async listWeighIns(clientId) {
      const rows = check(await sb.from("progress_measurements").select("id, measured_on, body_weight, weight_unit")
        .eq("client_id", clientId).not("body_weight", "is", null).order("measured_on"), "list weigh-ins") ?? [];
      return rows.map((r) => ({ id: r.id, measuredOn: r.measured_on, weightLb: r.weight_unit === "kg" ? Math.round(Number(r.body_weight) * 22.0462) / 10 : Number(r.body_weight) }));
    },
    async logWeight(clientId, on, weightLb) {
      check(await sb.from("progress_measurements").delete().eq("client_id", clientId).eq("measured_on", on).not("body_weight", "is", null), "replace weigh-in");
      check(await sb.from("progress_measurements").insert({ client_id: clientId, measured_on: on, body_weight: weightLb, weight_unit: "lb" }), "log weight");
    },
    async deleteWeighIn(clientId, id) {
      check(await sb.from("progress_measurements").delete().eq("client_id", clientId).eq("id", id), "delete weigh-in");
    },
    async listPhotos(clientId) {
      const rows = check(await sb.from("progress_photos").select(PHOTO_COLS).eq("client_id", clientId).order("taken_on"), "list photos") ?? [];
      return (rows as PhotoRow[]).map((r) => { const { clientId: _c, ...p } = toPhoto(r); void _c; return p; });
    },
    async getPhoto(id) {
      const r = check(await sb.from("progress_photos").select(PHOTO_COLS).eq("id", id).maybeSingle(), "get photo");
      return r ? toPhoto(r as PhotoRow) : null;
    },
    async addPhoto(clientId, input) {
      const id = randomUUID();
      const path = `${clientId}/${id}.jpg`;
      const up = await sb.storage.from(BUCKET).upload(path, input.bytes, { contentType: "image/jpeg", upsert: false });
      if (up.error) throw new BodyUserError("The photo couldn't be uploaded. Please try again.");
      if (input.isBefore) await clearBefore(clientId);
      const ins = await sb.from("progress_photos").insert({ id, client_id: clientId, storage_path: path, taken_on: input.takenOn, is_before: input.isBefore, shared_with_mentor: input.shared });
      if (ins.error) { await sb.storage.from(BUCKET).remove([path]); throw new Error("body store: add photo failed"); }
      return id;
    },
    async updatePhoto(clientId, id, patch) {
      if (patch.isBefore) await clearBefore(clientId);
      const row: Record<string, boolean> = {};
      if (patch.isBefore !== undefined) row.is_before = patch.isBefore;
      if (patch.shared !== undefined) row.shared_with_mentor = patch.shared;
      const r = check(await sb.from("progress_photos").update(row).eq("client_id", clientId).eq("id", id).select("id"), "update photo");
      if (!r?.length) throw new BodyUserError("That photo no longer exists.");
    },
    async deletePhoto(clientId, id) {
      const r = check(await sb.from("progress_photos").delete().eq("client_id", clientId).eq("id", id).select("storage_path"), "delete photo");
      if (!r?.length) throw new BodyUserError("That photo no longer exists.");
      await sb.storage.from(BUCKET).remove(r.map((x) => x.storage_path));
    },
    async readPhoto(path) {
      const r = await sb.storage.from(BUCKET).download(path);
      if (r.error || !r.data) return null;
      return new Uint8Array(await r.data.arrayBuffer());
    },
  };
}
