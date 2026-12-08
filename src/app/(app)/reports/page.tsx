import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { listClients } from "@/lib/billing";
import { InvoiceReport } from "./invoice-report";

async function Report() {
  const user = await requireUser();
  const clients = await listClients(user.id);
  return <InvoiceReport clients={clients.map((c) => ({ value: c.id, label: c.name }))} />;
}

export default function ReportsPage() {
  return (
    <main>
      <PageHeader title="Reports" />
      <section className="mx-auto max-w-3xl px-6 py-8">
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          <Report />
        </Suspense>
      </section>
    </main>
  );
}
