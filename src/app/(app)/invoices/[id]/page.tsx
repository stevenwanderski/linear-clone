import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { getInvoice } from "@/lib/billing";
import { formatInvoiceNumber } from "@/lib/time";
import { InvoiceDocument } from "@/components/invoice-document";
import { StatusSelect } from "../invoice-status";
import { PrintButton } from "@/components/print-button";
import { siteUrl } from "@/lib/brand";
import { DeleteInvoiceDialog, SendInvoiceDialog } from "./invoice-actions";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format;
const longDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format;
const day = (d: string) => longDate(new Date(`${d}T00:00:00Z`));

async function Invoice({ params }: Pick<PageProps<"/invoices/[id]">, "params">) {
  const user = await requireUser();
  const invoice = await getInvoice(user.id, (await params).id);
  if (!invoice) notFound();
  const number = formatInvoiceNumber(invoice.number);
  const from = invoice.businessName || user.name;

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
          <SendInvoiceDialog
            id={invoice.id}
            to={{ name: invoice.clientContactName, email: invoice.clientEmail }}
            defaultSubject={`Invoice ${number} from ${from}`}
            defaultMessage={`Hi ${invoice.clientContactName.split(" ")[0] || "there"},\n\nHere's invoice ${number} for ${money(invoice.totalCents / 100)}, due ${day(invoice.dueDate)}.\n\nThanks,\n${from}`}
            publicUrl={`${siteUrl}/i/${invoice.publicToken}`}
          />
          <DeleteInvoiceDialog id={invoice.id} number={number} />
        </PageHeader>
      </div>
      <section className="mx-auto max-w-3xl px-6 py-8 print:max-w-none print:p-0">
        <InvoiceDocument invoice={invoice} />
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
