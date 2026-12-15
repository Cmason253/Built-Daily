import "server-only";

export const EMAIL_FROM = "BUILT DAILY <hello@built-daily.app>";

export interface OutgoingEmail {
  to: string;
  subject: string;
  lines: string[];
  link: string;
  linkLabel: string;
  /** Small print under the message (e.g. how to turn reminders off). */
  footer: string;
  /** Shown above the message in preview mode. */
  banner?: string;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function renderEmail(m: OutgoingEmail): { html: string; text: string } {
  const banner = m.banner
    ? `<p style="margin:0 0 16px;padding:10px 12px;background:#fff7e6;border:1px solid #f0d9a8;border-radius:8px;font-size:13px;color:#7a5b16">${esc(m.banner)}</p>`
    : "";
  const body = m.lines.map((l) => `<p style="margin:0 0 12px">${esc(l)}</p>`).join("");
  const html = `<!doctype html><html><body style="margin:0;background:#f5f4f0;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1a1a1a">
<div style="max-width:520px;margin:0 auto;padding:28px 20px">
<p style="margin:0 0 20px;font-weight:700;letter-spacing:.12em;font-size:13px">BUILT DAILY</p>
<div style="background:#fff;border-radius:12px;padding:24px;font-size:15px;line-height:1.5">${banner}${body}
<p style="margin:20px 0 0"><a href="${esc(m.link)}" style="display:inline-block;background:#1a1a1a;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600">${esc(m.linkLabel)}</a></p></div>
<p style="margin:16px 4px 0;font-size:12px;color:#777">${esc(m.footer)}</p></div></body></html>`;
  const text = [m.banner, ...m.lines, "", `${m.linkLabel}: ${m.link}`, "", m.footer].filter((x) => x !== undefined).join("\n");
  return { html, text };
}

/** Sends through the Resend HTTP API. Returns an error string (no content) on failure. */
export async function sendEmail(apiKey: string, m: OutgoingEmail, idempotencyKey: string): Promise<string | null> {
  const { html, text } = renderEmail(m);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey.slice(0, 256) },
      body: JSON.stringify({ from: EMAIL_FROM, to: [m.to], subject: m.subject, html, text }),
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return null;
    return `resend ${res.status}`;
  } catch {
    return "resend unreachable";
  }
}
