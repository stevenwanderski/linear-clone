import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { getInvoice } from "@/lib/billing";
import { formatInvoiceNumber } from "@/lib/time";
import { InvoiceDocument } from "@/components/invoice-document";
import { MarkPaidDialog, PaidLabel, StatusBadge, ViewedLabel } from "../invoice-status";
import { siteUrl } from "@/lib/brand";
import { fromAddress } from "@/lib/email";
import { InvoiceMenu, SendInvoiceDialog } from "./invoice-actions";

async function Invoice({ params }: Pick<PageProps<"/invoices/[id]">, "params">) {
  const user = await requireUser();
  const invoice = await getInvoice(user.id, (await params).id);
  if (!invoice) notFound();
  const number = formatInvoiceNumber(invoice.number);
  const from = invoice.businessName || user.name;
  const publicUrl = `${siteUrl}/i/${invoice.publicToken}`;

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
              {/* What state it's in sits with the title; the buttons on the right are only for acting on it. */}
              <span className="ml-2 flex items-center gap-2 font-normal">
                <StatusBadge status={invoice.status} />
                {invoice.status === "paid" ? <PaidLabel paidDate={invoice.paidDate} /> : <ViewedLabel status={invoice.status} viewedAt={invoice.viewedAt} />}
              </span>
            </>
          }
        >
          {/* One main (dark) button, the next step: send a draft, then mark a sent invoice paid. */}
          {invoice.status !== "paid" && <MarkPaidDialog invoiceId={invoice.id} primary={invoice.status === "sent"} />}
          <SendInvoiceDialog
            primary={invoice.status === "draft"}
            id={invoice.id}
            from={{ name: from, email: fromAddress }}
            to={{ name: invoice.clientContactName, email: invoice.clientEmail }}
            replyTo={user.email}
            defaultSubject={`Invoice ${number} from ${from}`}
            defaultMessage={`Hi ${invoice.clientContactName.split(" ")[0] || "there"},\n\nHere's invoice ${number}. You can view, print or save it with the button below.\n\nThanks,\n${from}`}
            email={{ fromName: from, number: invoice.number, totalCents: invoice.totalCents, dueDate: invoice.dueDate, url: publicUrl }}
          />
          <InvoiceMenu id={invoice.id} number={number} url={publicUrl} status={invoice.status} />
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
