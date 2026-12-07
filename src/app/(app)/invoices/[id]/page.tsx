import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { getInvoice } from "@/lib/billing";
import { formatDuration, formatInvoiceNumber } from "@/lib/time";
import { StatusSelect } from "../invoice-status";
import { DeleteInvoiceDialog, PrintButton } from "./invoice-actions";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format;
const longDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format;
const day = (d: string) => longDate(new Date(`${d}T00:00:00Z`));

async function Invoice({ params }: Pick<PageProps<"/invoices/[id]">, "params">) {
  const user = await requireUser();
  const invoice = await getInvoice(user.id, (await params).id);
  if (!invoice) notFound();
  const number = formatInvoiceNumber(invoice.number);

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={
            <>
              <Link href="/invoices" className="text-muted-foreground hover:text-foreground">
                Invoices
              </Link>
              <span className="text-muted-foreground">/</span>
              <span>{number}</span>
            </>
          }
        >
          <StatusSelect invoiceId={invoice.id} status={invoice.status} />
          <PrintButton />
          <DeleteInvoiceDialog id={invoice.id} number={number} />
        </PageHeader>
      </div>
      <section className="mx-auto max-w-3xl px-6 py-8 print:max-w-none print:p-0">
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
                  <td className="py-2 text-right tabular-nums">{formatDuration(l.minutes)}</td>
                  <td className="py-2 text-right tabular-nums">{money(l.rateCents / 100)}</td>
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
      </section>
    </>
  );
}

// The invoice id comes from the URL, which is only known at request time, so the content streams in.
export default function InvoicePage({ params }: PageProps<"/invoices/[id]">) {
  return (
    <main>
      <Suspense
        fallback={
          <>
            <div className="h-12 border-b" />
            <Skeleton className="mx-auto mt-8 h-96 max-w-3xl" />
          </>
        }
      >
        <Invoice params={params} />
      </Suspense>
    </main>
  );
}
