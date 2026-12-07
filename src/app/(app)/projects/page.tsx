import { Suspense } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { listClientProjects, listClients } from "@/lib/billing";
import { ProjectDialog } from "../clients/client-dialogs";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format;

// Every client project in one list: add (picking the client), edit or delete them here.
async function Projects() {
  const user = await requireUser();
  const [clients, projects] = await Promise.all([listClients(user.id), listClientProjects(user.id)]);
  const options = clients.map((c) => ({ id: c.id, name: c.name, rateCents: c.rateCents }));

  return (
    <>
      <PageHeader title="Projects">{clients.length > 0 && <ProjectDialog clients={options} />}</PageHeader>
      <section className="mx-auto max-w-3xl px-6 py-8">
        {clients.length === 0 ? (
          <p className="rounded-lg border border-dashed p-6 text-center text-[13px] text-muted-foreground">
            Projects belong to a client.{" "}
            <Link href="/clients" className="font-medium text-foreground underline-offset-2 hover:underline">
              Add a client
            </Link>{" "}
            first.
          </p>
        ) : projects.length === 0 ? (
          <p className="rounded-lg border border-dashed p-6 text-center text-[13px] text-muted-foreground">
            No projects yet. Use <span className="font-medium text-foreground">New project</span> to add one with its hourly rate.
          </p>
        ) : (
          <div className="overflow-hidden rounded-lg border">
            <table className="w-full text-[13px]">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 text-left font-medium">Project</th>
                  <th className="px-4 py-2 text-left font-medium">Client</th>
                  <th className="px-4 py-2 text-right font-medium">Hourly rate</th>
                  <th className="w-12 px-2 py-2">
                    <span className="sr-only">Edit</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {projects.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2 font-medium">{p.name}</td>
                    <td className="px-4 py-2">
                      <Link href={`/clients/${p.clientId}`} className="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
                        {p.clientName}
                      </Link>
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">{money(p.rateCents / 100)}</td>
                    <td className="px-2 py-2 text-right">
                      <ProjectDialog clientId={p.clientId} project={p} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

export default function ProjectsPage() {
  return (
    <main>
      {/* Reads the session and the database at request time, so it streams in behind a boundary. */}
      <Suspense
        fallback={
          <>
            <div className="h-12 border-b" />
            <Skeleton className="mx-auto mt-8 h-24 max-w-3xl" />
          </>
        }
      >
        <Projects />
      </Suspense>
    </main>
  );
}
