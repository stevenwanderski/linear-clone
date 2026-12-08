import { Suspense } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { listClients, listInvoices } from "@/lib/billing";
import { formatInvoiceNumber } from "@/lib/time";
import { ClientFilter } from "./client-filter";
import { StatusBadge, ViewedLabel } from "./invoice-status";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format;
const shortDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format;
const day = (d: string) => shortDate(new Date(`${d}T00:00:00Z`));

type Invoice = Awaited<ReturnType<typeof listInvoices>>[number];
const statusOrder = ["draft", "sent", "paid"];
// Sortable columns: header label, alignment, and the value to sort by. Dates are YYYY-MM-DD, so they sort as text.
const columns = {
  number: { label: "Number", right: false, value: (i: Invoice) => i.number },
  client: { label: "Client", right: false, value: (i: Invoice) => i.clientName.toLowerCase() },
  issued: { label: "Issued", right: false, value: (i: Invoice) => i.issueDate },
  due: { label: "Due", right: false, value: (i: Invoice) => i.dueDate },
  status: { label: "Status", right: false, value: (i: Invoice) => statusOrder.indexOf(i.status) },
  total: { label: "Total", right: true, value: (i: Invoice) => i.totalCents },
};
type Column = keyof typeof columns;

async function InvoiceTable({ searchParams }: Pick<PageProps<"/invoices">, "searchParams">) {
  const user = await requireUser();
  const params = await searchParams;
  // Newest number first unless the URL asks for something else.
  const sort: Column = typeof params.sort === "string" && params.sort in columns ? (params.sort as Column) : "number";
  const dir = params.dir === "asc" || params.dir === "desc" ? params.dir : sort === "number" ? "desc" : "asc";
  const client = typeof params.client === "string" ? params.client : null;
  const { value } = columns[sort];
  const [all, clients] = await Promise.all([listInvoices(user.id), listClients(user.id)]);
  // listInvoices returns newest number first, and sort() is stable, so ties stay in that order.
  const invoices = all
    .filter((i) => !client || i.clientId === client)
    .sort((a, b) => {
      const [x, y] = [value(a), value(b)];
      return (x < y ? -1 : x > y ? 1 : 0) * (dir === "asc" ? 1 : -1);
    });
  // Sort links keep the client filter.
  const sortHref = (key: Column, d: string) => `/invoices?${new URLSearchParams({ ...(client && { client }), sort: key, dir: d })}`;

  if (all.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-6 text-center text-[13px] text-muted-foreground">
        No invoices yet. Use <span className="font-medium text-foreground">New invoice</span> to bill a client for their unbilled time.
      </p>
    );
  }

  return (
    <div className="grid gap-4">
      <ClientFilter clients={clients.map((c) => ({ value: c.id, label: c.name }))} value={client} />
      <div className="overflow-hidden rounded-lg border">
        <table className="w-full text-[13px]">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              {(Object.keys(columns) as Column[]).map((key) => {
                const active = key === sort;
                const Arrow = dir === "asc" ? ArrowUp : ArrowDown;
                return (
                  <th
                    key={key}
                    aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : undefined}
                    className={`px-4 py-2 font-medium ${columns[key].right ? "text-right" : "text-left"}`}
                  >
                    {/* Clicking the sorted column flips it; another column starts ascending. */}
                    <Link
                      href={sortHref(key, active && dir === "asc" ? "desc" : "asc")}
                      replace
                      scroll={false}
                      className={`inline-flex items-center gap-1 hover:text-foreground ${active ? "text-foreground" : ""}`}
                    >
                      {columns[key].label}
                      {active && <Arrow className="size-3" aria-hidden />}
                    </Link>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y">
            {invoices.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-muted-foreground">
                  No invoices for this client.
                </td>
              </tr>
            )}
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
    </div>
  );
}

export default function InvoicesPage({ searchParams }: PageProps<"/invoices">) {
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
          <InvoiceTable searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}
