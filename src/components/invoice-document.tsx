import type { getInvoice } from "@/lib/billing";
import { formatDuration, formatInvoiceNumber } from "@/lib/time";

type Invoice = NonNullable<Awaited<ReturnType<typeof getInvoice>>>;

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format;
const longDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format;
const day = (d: string) => longDate(new Date(`${d}T00:00:00Z`));

// The invoice itself, as the client sees it: in the app, on its public link, and on paper.
export function InvoiceDocument({ invoice }: { invoice: Invoice }) {
  const number = formatInvoiceNumber(invoice.number);
  return (
    <article className="grid gap-8 rounded-lg border p-8 text-[13px] print:rounded-none print:border-0 print:p-0">
      <div className="flex justify-between gap-8">
        <div>
          <p className="text-base font-semibold">{invoice.businessName || "Your business"}</p>
          <p className="whitespace-pre-line text-muted-foreground">{invoice.businessAddress}</p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-semibold">Invoice</p>
          <p className="text-muted-foreground">#{number}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-8">
        <div>
          <p className="mb-1 text-xs font-medium text-muted-foreground uppercase">Bill to</p>
          <p className="font-medium">{invoice.clientName}</p>
          <p>{invoice.clientContactName}</p>
          <p>{invoice.clientEmail}</p>
          <p className="whitespace-pre-line text-muted-foreground">{invoice.clientAddress}</p>
        </div>
        <dl className="grid grid-cols-[auto_auto] content-start justify-end gap-x-6 gap-y-1">
          <dt className="text-muted-foreground">Issued</dt>
          <dd className="text-right">{day(invoice.issueDate)}</dd>
          <dt className="text-muted-foreground">Due</dt>
          <dd className="text-right">{day(invoice.dueDate)}</dd>
          <dt className="text-muted-foreground">For time</dt>
          <dd className="text-right">
            {day(invoice.periodStart)} – {day(invoice.periodEnd)}
          </dd>
        </dl>
      </div>

      <table className="w-full">
        <thead className="border-b text-xs text-muted-foreground">
          <tr>
            <th className="py-2 text-left font-medium">Project</th>
            <th className="py-2 text-right font-medium">Hours</th>
            <th className="py-2 text-right font-medium">Rate</th>
            <th className="py-2 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {invoice.lines.map((l) => (
            <tr key={l.id}>
              <td className="py-2">{l.description}</td>
              <td className="py-2 text-right tabular-nums">{l.minutes == null ? "" : formatDuration(l.minutes)}</td>
              <td className="py-2 text-right tabular-nums">{l.rateCents == null ? "" : money(l.rateCents / 100)}</td>
              <td className="py-2 text-right tabular-nums">{money(l.amountCents / 100)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t">
          <tr>
            <td colSpan={3} className="pt-3 text-right font-medium">
              Total
            </td>
            <td className="pt-3 text-right text-base font-semibold tabular-nums">{money(invoice.totalCents / 100)}</td>
          </tr>
        </tfoot>
      </table>

      {invoice.notes && <p className="whitespace-pre-line text-muted-foreground">{invoice.notes}</p>}
    </article>
  );
}
