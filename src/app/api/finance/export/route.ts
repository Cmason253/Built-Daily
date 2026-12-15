import { getViewer } from "@/lib/auth/viewer";
import { loadFinance } from "@/lib/dal/finance";
import { toDateKey } from "@/lib/domain/dates";
import { csvCell, dollars, netCents, PRODUCT_LABELS } from "@/lib/domain/finance";

export const runtime = "nodejs";

/**
 * Administrator-only CSV of payments in a date range: those paid in the range, plus every payment
 * still scheduled, pending or failed (so the file shows what's owed). Never cached.
 */
export async function GET(req: Request) {
  const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "private, no-store" } });
  const viewer = await getViewer();
  if (!viewer?.isAdmin) return notFound();
  const url = new URL(req.url);
  const f = await loadFinance(viewer, { range: url.searchParams.get("range") ?? undefined, from: url.searchParams.get("from") ?? undefined, to: url.searchParams.get("to") ?? undefined });
  const { from, to } = f.summary.range;
  const paidOn = (iso: string | null) => (iso ? toDateKey(iso, f.timezone) : "");
  const rows = f.payments
    .filter((p) => {
      const d = paidOn(p.paidAt);
      return (d && d >= from && d <= to) || ["scheduled", "pending", "failed"].includes(p.status);
    })
    .sort((a, b) => (paidOn(a.paidAt) || a.dueDate || "9999").localeCompare(paidOn(b.paidAt) || b.dueDate || "9999"));
  const header = ["Paid on", "Due date", "Client", "Program", "Description", "Installment", "Status", "Amount", "Refunded", "Net collected"];
  const lines = [header.map(csvCell).join(",")];
  for (const p of rows) {
    lines.push([
      paidOn(p.paidAt), p.dueDate ?? "", f.clientNames[p.clientId] ?? "Former client", PRODUCT_LABELS[p.productKind], p.description,
      p.installmentNumber && p.installmentsTotal ? `${p.installmentNumber} of ${p.installmentsTotal}` : "",
      p.status, dollars(p.amountCents), dollars(p.refundedAmountCents ?? 0), dollars(netCents(p)),
    ].map(csvCell).join(","));
  }
  return new Response(lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="built-daily-payments-${from}-to-${to}.csv"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
