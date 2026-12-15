import { describe, expect, it } from "vitest";
import { InvalidImageError, sanitizeJpeg } from "@/lib/community/jpeg";
import { initialsOf, runPosition, showTimestampBefore, suggestedDisplayName, tallyReactions } from "@/lib/domain/community";

const seg = (marker: number, payload: number[]) => [0xff, marker, (payload.length + 2) >> 8, (payload.length + 2) & 0xff, ...payload];

/** A structurally valid JPEG: SOI, JFIF, EXIF (with a fake GPS string), comment, SOF0 640x480, SOS, data, EOI. */
function fakeJpeg({ exif = true } = {}) {
  const gps = Array.from(new TextEncoder().encode("Exif\0\0GPS 47.6062N 122.3321W"));
  return new Uint8Array([
    0xff, 0xd8,
    ...seg(0xe0, Array.from(new TextEncoder().encode("JFIF\0")).concat([1, 1, 0, 0, 1, 0, 1, 0, 0])),
    ...(exif ? seg(0xe1, gps) : []),
    ...seg(0xfe, Array.from(new TextEncoder().encode("taken at home"))),
    ...seg(0xc0, [8, 0x01, 0xe0, 0x02, 0x80, 1, 1, 0x11, 0]),
    ...seg(0xda, [1, 1, 0, 0, 0x3f, 0]),
    0x12, 0x34, 0xff, 0x00, 0x56,
    0xff, 0xd9,
  ]);
}

const text = (b: Uint8Array) => new TextDecoder("latin1").decode(b);

describe("sanitizeJpeg", () => {
  it("strips EXIF (GPS) and comments, keeps JFIF and image data, reads dimensions", () => {
    const { bytes, width, height } = sanitizeJpeg(fakeJpeg());
    expect(width).toBe(640);
    expect(height).toBe(480);
    expect(text(bytes)).not.toContain("GPS");
    expect(text(bytes)).not.toContain("taken at home");
    expect(text(bytes)).toContain("JFIF");
    expect(Array.from(bytes.slice(-7))).toEqual([0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd9]);
  });

  it("is a no-op on metadata for an already-clean image", () => {
    const clean = sanitizeJpeg(fakeJpeg({ exif: false })).bytes;
    expect(sanitizeJpeg(clean).bytes).toEqual(clean);
  });

  it("rejects non-JPEG and corrupt input", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(() => sanitizeJpeg(png)).toThrow(InvalidImageError);
    expect(() => sanitizeJpeg(fakeJpeg().slice(0, 30))).toThrow(InvalidImageError);
    const noSof = new Uint8Array([0xff, 0xd8, ...seg(0xda, [1, 1, 0, 0, 0x3f, 0]), 0xff, 0xd9]);
    expect(() => sanitizeJpeg(noSof)).toThrow(InvalidImageError);
  });
});

describe("community helpers", () => {
  const at = (min: number) => new Date(Date.UTC(2026, 11, 15, 12, min)).toISOString();
  const m = (id: string, authorId: string, min: number) => ({ id, authorId, createdAt: at(min) });

  it("suggests a first name + initial and builds initials", () => {
    expect(suggestedDisplayName("Marcus Reed")).toBe("Marcus R.");
    expect(suggestedDisplayName("  Priya  van Nair ")).toBe("Priya N.");
    expect(suggestedDisplayName("Cher")).toBe("Cher");
    expect(initialsOf("Marcus R.")).toBe("MR");
    expect(initialsOf("Former member")).toBe("FM");
    expect(initialsOf("")).toBe("?");
  });

  it("shows a timestamp on the first message and after 15 quiet minutes", () => {
    expect(showTimestampBefore(undefined, m("a", "u1", 0))).toBe(true);
    expect(showTimestampBefore(m("a", "u1", 0), m("b", "u2", 14))).toBe(false);
    expect(showTimestampBefore(m("a", "u1", 0), m("b", "u2", 15))).toBe(true);
  });

  it("groups same-author runs within 5 minutes", () => {
    const list = [m("a", "u1", 0), m("b", "u1", 2), m("c", "u1", 9), m("d", "u2", 10)];
    expect(runPosition(list, 0)).toEqual({ first: true, last: false });
    expect(runPosition(list, 1)).toEqual({ first: false, last: true });
    expect(runPosition(list, 2)).toEqual({ first: true, last: true });
    expect(runPosition(list, 3)).toEqual({ first: true, last: true });
  });

  it("tallies reactions in a stable order and flags the viewer's", () => {
    const t = tallyReactions([{ userId: "u2", kind: "fire" }, { userId: "u1", kind: "heart" }, { userId: "u3", kind: "fire" }], "u3");
    expect(t).toEqual([
      { kind: "heart", emoji: "❤️", count: 1, mine: false },
      { kind: "fire", emoji: "🔥", count: 2, mine: true },
    ]);
  });
});
