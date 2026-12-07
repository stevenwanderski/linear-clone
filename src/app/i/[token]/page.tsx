import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InvoiceDocument } from "@/components/invoice-document";
import { PrintButton } from "@/components/print-button";
import { Skeleton } from "@/components/ui/skeleton";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { getPublicInvoice, markInvoiceViewed } from "@/lib/billing";

// The URL is the secret: keep it out of search engines and out of Referer headers.
export const metadata: Metadata = { title: "Invoice", robots: { index: false, follow: false }, referrer: "no-referrer" };

async function PublicInvoice({ params }: Pick<PageProps<"/i/[token]">, "params">) {
  const invoice = await getPublicInvoice((await params).token);
  if (!invoice) notFound();
  // The first visit from anyone but you (e.g. your own Preview) marks it viewed.
  const session = await auth.api.getSession({ headers: await headers() });
  if (session?.user.id !== invoice.ownerId) await markInvoiceViewed(invoice.id);
  return (
    <>
      <div className="mb-4 flex justify-end print:hidden">
        <PrintButton />
      </div>
      <InvoiceDocument invoice={invoice} />
    </>
  );
}

// What the client sees from the email's link: just the invoice, no sign-in, no app around it.
export default function PublicInvoicePage({ params }: PageProps<"/i/[token]">) {
  return (
    // Always light, whatever theme the viewer's browser last used here: it's a document for the client.
    <div className="light flex-1 bg-background text-foreground [color-scheme:light]">
      <main className="mx-auto max-w-3xl px-6 py-10 print:max-w-none print:p-0">
        <Suspense fallback={<Skeleton className="h-96 w-full" />}>
          <PublicInvoice params={params} />
        </Suspense>
      </main>
    </div>
  );
}
