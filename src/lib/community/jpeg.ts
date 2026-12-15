/**
 * Minimal JPEG sanitiser for group chat photos. Phones embed EXIF metadata (GPS location, device,
 * timestamps) in APP1; the browser re-encodes photos before upload, but the server never trusts that.
 * Removes APP1 (EXIF/XMP), APP12, APP13 (IPTC/Photoshop) and comments; keeps JFIF, ICC colour and
 * Adobe segments. Rejects anything that isn't a well-formed baseline/progressive JPEG.
 */

const STRIP = new Set([0xe1, 0xec, 0xed, 0xfe]);
const SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

export class InvalidImageError extends Error {}

export function sanitizeJpeg(input: Uint8Array): { bytes: Uint8Array; width: number; height: number } {
  const b = input;
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) throw new InvalidImageError("Not a JPEG");
  const out: Uint8Array[] = [b.subarray(0, 2)];
  let i = 2;
  let width = 0;
  let height = 0;
  while (i < b.length) {
    if (b[i] !== 0xff) throw new InvalidImageError("Corrupt JPEG");
    let marker = b[i + 1];
    while (marker === 0xff) { i++; marker = b[i + 1]; } // fill bytes
    if (marker === undefined) throw new InvalidImageError("Truncated JPEG");
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { out.push(b.subarray(i, i + 2)); i += 2; continue; }
    if (marker === 0xd9) { out.push(b.subarray(i, i + 2)); break; }
    if (i + 4 > b.length) throw new InvalidImageError("Truncated JPEG");
    const len = (b[i + 2] << 8) | b[i + 3];
    if (len < 2 || i + 2 + len > b.length) throw new InvalidImageError("Corrupt JPEG");
    if (SOF.has(marker)) {
      height = (b[i + 5] << 8) | b[i + 6];
      width = (b[i + 7] << 8) | b[i + 8];
    }
    if (marker === 0xda) {
      // Start of scan: everything after is entropy-coded image data up to EOI; copy the rest as-is.
      out.push(b.subarray(i));
      i = b.length;
      break;
    }
    if (!STRIP.has(marker)) out.push(b.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  if (!width || !height) throw new InvalidImageError("JPEG has no dimensions");
  const total = out.reduce((n, p) => n + p.length, 0);
  const bytes = new Uint8Array(total);
  let o = 0;
  for (const p of out) { bytes.set(p, o); o += p.length; }
  return { bytes, width, height };
}
