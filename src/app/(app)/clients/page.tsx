import { Suspense } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { listClientProjects, listClients } from "@/lib/billing";
import { ClientDialog } from "./client-dialogs";

async function ClientTable() {
  const user = await requireUser();
  const [clients, projects] = await Promise.all([listClients(user.id), listClientProjects(user.id)]);

  if (clients.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-6 text-center text-[13px] text-muted-foreground">
        No clients yet. Use <span className="font-medium text-foreground">New client</span> to add the people you bill.
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border">
      <table className="w-full text-[13px]">
        <thead className="bg-muted/50 text-xs text-muted-foreground">
          <tr>
            <th className="px-4 py-2 text-left font-medium">Client</th>
            <th className="px-4 py-2 text-left font-medium">Contact</th>
            <th className="px-4 py-2 text-right font-medium">Projects</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {clients.map((c) => (
            // The whole row is the link: the name's link stretches over it with an ::after overlay.
            <tr key={c.id} className="relative hover:bg-muted/50">
              <td className="px-4 py-2.5 font-medium">
                <Link href={`/clients/${c.id}`} className="after:absolute after:inset-0">
                  {c.name}
                </Link>
              </td>
              <td className="max-w-64 px-4 py-2.5">
                <div className="truncate">{c.contactName || "—"}</div>
                <div className="truncate text-xs text-muted-foreground">{c.email}</div>
              </td>
              <td className="px-4 py-2.5 text-right tabular-nums">{projects.filter((p) => p.clientId === c.id).length}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ClientsPage() {
  return (
    <main>
      <PageHeader title="Clients">
        <ClientDialog />
      </PageHeader>
      <section className="mx-auto max-w-3xl px-6 py-8">
        {/* Reads the session and the database at request time, so it streams in behind a boundary. */}
        <Suspense fallback={<Skeleton className="h-24 w-full" />}>
          <ClientTable />
        </Suspense>
      </section>
    </main>
  );
}
