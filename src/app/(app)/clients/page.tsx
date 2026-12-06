import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { listClientProjects, listClients } from "@/lib/billing";
import { Clients } from "./clients";

async function ClientList() {
  const user = await requireUser();
  const [clients, projects] = await Promise.all([listClients(user.id), listClientProjects(user.id)]);
  return (
    <Clients
      clients={clients.map((c) => ({ id: c.id, name: c.name, projects: projects.filter((p) => p.clientId === c.id) }))}
    />
  );
}

export default function ClientsPage() {
  return (
    <main>
      <PageHeader title="Clients" />
      <section className="mx-auto grid max-w-2xl gap-4 px-6 py-8">
        {/* Reads the session and the database at request time, so it streams in behind a boundary. */}
        <Suspense fallback={<Skeleton className="h-24 w-full" />}>
          <ClientList />
        </Suspense>
      </section>
    </main>
  );
}
