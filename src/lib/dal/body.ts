import "server-only";
import type { Viewer } from "../auth/viewer";
import { getBodyStore } from "../body/store";
import { getNow } from "../config/env";
import { ageOn, beforeAndCurrent, weightSummary, type BodyStats, type ProgressPhoto, type WeighIn } from "../domain/body";
import { toDateKey } from "../domain/dates";
import { getRepository } from "../repo";
import { AccessDeniedError, canViewClient } from "./access";

export interface BodyView {
  isSelf: boolean;
  stats: BodyStats;
  age: number | null;
  weighIns: WeighIn[];
  weight: ReturnType<typeof weightSummary>;
  /** False when the client turned weight tracking off: weight is hidden everywhere. */
  weightEnabled: boolean;
  /** For the client: all their photos. For their mentor: only photos the client shared. */
  photos: ProgressPhoto[];
  before: ProgressPhoto | null;
  current: ProgressPhoto | null;
  today: string;
}

/** Client themself, or a mentor/admin who coaches them. Anyone else gets "not found". */
/** `weightEnabled` comes from the client profile the caller already loaded. */
export async function loadBody(viewer: Viewer, clientId: string, weightEnabled: boolean): Promise<BodyView> {
  const repo = await getRepository();
  if (!(await canViewClient(viewer, clientId, repo))) throw new AccessDeniedError();
  const profile = await repo.getProfile(clientId);
  if (!profile) throw new AccessDeniedError();
  const isSelf = viewer.id === clientId;
  const store = await getBodyStore();
  const today = toDateKey(getNow(), profile.timezone);
  const [stats, weighInsAll, photosAll] = await Promise.all([store.getStats(clientId), store.listWeighIns(clientId), store.listPhotos(clientId)]);
  const weighIns = weightEnabled ? weighInsAll : [];
  const photos = isSelf ? photosAll : photosAll.filter((p) => p.sharedWithMentor);
  return {
    isSelf, stats, age: stats.birthDate ? ageOn(stats.birthDate, today) : null,
    weighIns, weight: weightSummary(weighIns), weightEnabled, photos, ...beforeAndCurrent(photos), today,
  };
}
