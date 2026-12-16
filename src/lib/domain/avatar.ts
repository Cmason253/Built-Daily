/** The URL the app shows for a stored profile photo. `v` changes with every upload so browsers refetch. */
export function avatarUrlFor(userId: string, path: string | null | undefined): string | null {
  if (!path) return null;
  const v = path.split("/").pop()?.replace(/\.jpg$/, "") ?? "1";
  return `/api/avatar/${userId}?v=${encodeURIComponent(v)}`;
}
