import { describe, expect, it } from "vitest";
import { signDemoSession, verifyDemoSession } from "@/lib/auth/demo-session";
import { canCoachClient, canViewClient } from "@/lib/dal/access";
import type { Viewer } from "@/lib/auth/viewer";
import type { Repository } from "@/lib/repo/types";
import { rateLimit } from "@/lib/security/rate-limit";

const SECRET = "x".repeat(40);

describe("demo session tokens", () => {
  it("round-trips a valid token", async () => {
    const t = await signDemoSession("user-1", SECRET);
    expect((await verifyDemoSession(t, SECRET))?.sub).toBe("user-1");
  });
  it("rejects tampered payloads, wrong secrets and expired tokens", async () => {
    const t = await signDemoSession("user-1", SECRET);
    const [body, sig] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ sub: "admin", iat: 0, exp: 9e9 })).toString("base64url");
    expect(await verifyDemoSession(`${forged}.${sig}`, SECRET)).toBeNull();
    expect(await verifyDemoSession(`${body}.${sig}`, "y".repeat(40))).toBeNull();
    expect(await verifyDemoSession(t, SECRET, Math.floor(Date.now() / 1000) + 9 * 3600)).toBeNull();
    expect(await verifyDemoSession("garbage", SECRET)).toBeNull();
    expect(await verifyDemoSession(undefined, SECRET)).toBeNull();
  });
});

const repo = {
  listAllClientIds: async () => ["c1", "c2"],
  listClientIdsForMentor: async (m: string) => (m === "mentorA" ? ["c1"] : m === "mentorB" ? ["c2"] : []),
} as unknown as Repository;

const viewer = (id: string, roles: Viewer["roles"]): Viewer => ({
  id, roles, profile: {} as Viewer["profile"], isAdmin: roles.includes("super_admin"), isStaff: roles.includes("super_admin") || roles.includes("mentor"), isClient: roles.includes("client"), mode: "demo",
});

describe("application-level authorization", () => {
  it("clients can view only themselves and never coach", async () => {
    const c1 = viewer("c1", ["client"]);
    expect(await canViewClient(c1, "c1", repo)).toBe(true);
    expect(await canViewClient(c1, "c2", repo)).toBe(false);
    expect(await canCoachClient(c1, "c1", repo)).toBe(false);
  });
  it("mentors can coach assigned clients only", async () => {
    const a = viewer("mentorA", ["mentor"]);
    expect(await canCoachClient(a, "c1", repo)).toBe(true);
    expect(await canCoachClient(a, "c2", repo)).toBe(false);
    expect(await canViewClient(a, "c2", repo)).toBe(false);
  });
  it("the super administrator can coach any existing client", async () => {
    const admin = viewer("admin", ["super_admin"]);
    expect(await canCoachClient(admin, "c2", repo)).toBe(true);
    expect(await canCoachClient(admin, "does-not-exist", repo)).toBe(false);
  });
});

describe("rate limiting", () => {
  it("blocks after the limit within a window", () => {
    const key = `t-${Math.random()}`;
    for (let i = 0; i < 3; i++) expect(rateLimit(key, 3, 1000, 0).ok).toBe(true);
    expect(rateLimit(key, 3, 1000, 10).ok).toBe(false);
    expect(rateLimit(key, 3, 1000, 2000).ok).toBe(true);
  });
});
