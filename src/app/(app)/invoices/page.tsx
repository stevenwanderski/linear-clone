import { Suspense } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { listInvoices } from "@/lib/billing";
import { formatInvoiceNumber } from "@/lib/time";
import { StatusBadge, ViewedLabel } from "./invoice-status";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format;
const shortDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format;
const day = (d: string) => shortDate(new Date(`${d}T00:00:00Z`));

async function InvoiceTable() {
  const user = await requireUser();
  const invoices = await listInvoices(user.id);

  if (invoices.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-6 text-center text-[13px] text-muted-foreground">
        No invoices yet. Use <span className="font-medium text-foreground">New invoice</span> to bill a client for their unbilled time.
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border">
      <table className="w-full text-[13px]">
        <thead className="bg-muted/50 text-xs text-muted-foreground">
          <tr>
            <th className="px-4 py-2 text-left font-medium">Number</th>
            <th className="px-4 py-2 text-left font-medium">Client</th>
            <th className="px-4 py-2 text-left font-medium">Issued</th>
            <th className="px-4 py-2 text-left font-medium">Due</th>
            <th className="px-4 py-2 text-left font-medium">Status</th>
            <th className="px-4 py-2 text-right font-medium">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {invoices.map((i) => (
            // The whole row is the link: the number's link stretches over it with an ::after overlay.
            <tr key={i.id} className="relative hover:bg-muted/50">
              <td className="px-4 py-2.5 font-medium tabular-nums">
                <Link href={`/invoices/${i.id}`} className="after:absolute after:inset-0">
                  {formatInvoiceNumber(i.number)}
                </Link>
              </td>
              <td className="px-4 py-2.5">{i.clientName}</td>
              <td className="px-4 py-2.5 text-muted-foreground">{day(i.issueDate)}</td>
              <td className="px-4 py-2.5 text-muted-foreground">{day(i.dueDate)}</td>
              <td className="px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <StatusBadge status={i.status} />
                  <ViewedLabel status={i.status} viewedAt={i.viewedAt} />
                </div>
              </td>
              <td className="px-4 py-2.5 text-right tabular-nums">{money(i.totalCents / 100)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function InvoicesPage() {
  return (
    <main>
      <PageHeader title="Invoices">
        <Button size="sm" nativeButton={false} render={<Link href="/invoices/new" />}>
          New invoice
        </Button>
      </PageHeader>
      <section className="mx-auto max-w-4xl px-6 py-8">
        {/* Reads the session and the database at request time, so it streams in behind a boundary. */}
        <Suspense fallback={<Skeleton className="h-24 w-full" />}>
          <InvoiceTable />
        </Suspense>
      </section>
    </main>
  );
}
