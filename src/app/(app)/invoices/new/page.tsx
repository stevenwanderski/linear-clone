import { Suspense } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { getBillingSettings, listClients } from "@/lib/billing";
import { NewInvoiceForm } from "./new-invoice-form";

async function Form() {
  const user = await requireUser();
  const [clients, settings] = await Promise.all([listClients(user.id), getBillingSettings(user.id)]);
  if (clients.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-6 text-center text-[13px] text-muted-foreground">
        No clients yet.{" "}
        <Link href="/clients" className="underline underline-offset-2">
          Add a client
        </Link>{" "}
        and log some time first.
      </p>
    );
  }
  return (
    <NewInvoiceForm
      clients={clients.map((c) => ({ value: c.id, label: c.name }))}
      nextNumber={settings.nextInvoiceNumber}
      defaultNotes={settings.notes}
    />
  );
}

export default function NewInvoicePage() {
  return (
    <main>
      <PageHeader title="New invoice" />
      <section className="mx-auto max-w-3xl px-6 py-8">
        {/* Reads the session and the database at request time, so it streams in behind a boundary. */}
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          <Form />
        </Suspense>
      </section>
    </main>
  );
}
