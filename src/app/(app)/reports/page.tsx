import { Suspense } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { listClients, listUnbilledTime } from "@/lib/billing";
import { formatDuration } from "@/lib/time";
import { cn } from "@/lib/utils";
import { InvoiceReport } from "./invoice-report";

async function Report() {
  const user = await requireUser();
  const clients = await listClients(user.id);
  return <InvoiceReport clients={clients.map((c) => ({ value: c.id, label: c.name }))} />;
}

async function UnbilledTime() {
  const user = await requireUser();
  const rows = await listUnbilledTime(user.id);
  return (
    <div className="overflow-hidden rounded-lg border">
      <table className="w-full text-[13px]">
        <thead className="bg-muted/50 text-xs text-muted-foreground">
          <tr>
            <th className="px-4 py-2 text-left font-medium">Client</th>
            <th className="px-4 py-2 text-right font-medium">Unbilled hours</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={2} className="px-4 py-6 text-center text-muted-foreground">
                No unbilled time.
              </td>
            </tr>
          ) : (
            rows.map((r) => (
              <tr key={r.clientId}>
                <td className="px-4 py-2.5">{r.clientName}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{formatDuration(r.minutes)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

// The tab lives in the URL (?tab=invoices), so a refresh or a shared link keeps it.
async function Reports({ searchParams }: Pick<PageProps<"/reports">, "searchParams">) {
  const tab = (await searchParams).tab === "invoices" ? "invoices" : "unbilled";
  const tabs = [
    { value: "unbilled", label: "Unbilled time", href: "/reports" },
    { value: "invoices", label: "Invoices", href: "/reports?tab=invoices" },
  ] as const;
  return (
    <section className="mx-auto grid max-w-3xl gap-6 px-6 py-8">
      <nav aria-label="Report" className="flex gap-4 border-b">
        {tabs.map(({ value, label, href }) => (
          <Link
            key={value}
            href={href}
            aria-current={tab === value ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 border-transparent pb-2 text-[13px] font-medium text-muted-foreground hover:text-foreground",
              tab === value && "border-foreground text-foreground",
            )}
          >
            {label}
          </Link>
        ))}
      </nav>
      <Suspense key={tab} fallback={<Skeleton className="h-64 w-full" />}>
        {tab === "invoices" ? <Report /> : <UnbilledTime />}
      </Suspense>
    </section>
  );
}

export default function ReportsPage({ searchParams }: PageProps<"/reports">) {
  return (
    <main>
      <PageHeader title="Reports" />
      <Suspense>
        <Reports searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
