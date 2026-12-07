import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { getClient, listClientProjects } from "@/lib/billing";
import { ClientDialog, ProjectDialog } from "../client-dialogs";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format;

async function ClientDetail({ params }: Pick<PageProps<"/clients/[id]">, "params">) {
  const user = await requireUser();
  const client = await getClient(user.id, (await params).id);
  if (!client) notFound();
  const projects = (await listClientProjects(user.id)).filter((p) => p.clientId === client.id);

  return (
    <>
      <PageHeader
        title={
          <>
            <Link href="/clients" className="text-muted-foreground hover:text-foreground">
              Clients
            </Link>
            <span className="text-muted-foreground">/</span>
            <span className="truncate">{client.name}</span>
          </>
        }
      >
        <ClientDialog
          client={{ id: client.id, name: client.name, contactName: client.contactName, email: client.email, address: client.address, rateCents: client.rateCents, projectCount: projects.length }}
        />
      </PageHeader>

      <section className="mx-auto grid max-w-3xl gap-8 px-6 py-8">
        <div className="grid gap-1">
          <h1 className="text-xl font-semibold">{client.name}</h1>
          {client.email ? (
            <p className="text-[13px]">
              {client.contactName} ·{" "}
              <a href={`mailto:${client.email}`} className="text-muted-foreground underline-offset-2 hover:underline">
                {client.email}
              </a>
            </p>
          ) : (
            <p className="text-[13px] text-muted-foreground">No contact yet. Add a name and email with Edit client.</p>
          )}
          {client.address ? (
            <p className="text-[13px] whitespace-pre-line text-muted-foreground">{client.address}</p>
          ) : (
            <p className="text-[13px] text-muted-foreground">No address yet. Add one with Edit client; it&apos;s printed on invoices.</p>
          )}
          <p className="text-[13px] text-muted-foreground">
            {client.rateCents == null ? "No default hourly rate" : `${money(client.rateCents / 100)}/hour default rate for new projects`}
          </p>
        </div>

        <div className="grid gap-3">
          <div className="flex items-center justify-between">
            <div className="grid gap-0.5">
              <h2 className="text-base font-semibold">Projects</h2>
              <p className="text-[13px] text-muted-foreground">You log time against these on the Time page.</p>
            </div>
            <ProjectDialog clientId={client.id} clientRateCents={client.rateCents} />
          </div>

          {projects.length === 0 ? (
            <p className="rounded-lg border border-dashed p-6 text-center text-[13px] text-muted-foreground">
              No projects yet. Add one with its hourly rate to start logging time.
            </p>
          ) : (
            <div className="overflow-hidden rounded-lg border">
              <table className="w-full text-[13px]">
                <thead className="bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 text-left font-medium">Project</th>
                    <th className="px-4 py-2 text-right font-medium">Hourly rate</th>
                    <th className="w-12 px-2 py-2">
                      <span className="sr-only">Edit</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {projects.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-2">{p.name}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{money(p.rateCents / 100)}</td>
                      <td className="px-2 py-2 text-right">
                        <ProjectDialog clientId={client.id} project={p} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

// The client id comes from the URL, which is only known at request time, so the content streams in.
export default function ClientPage({ params }: PageProps<"/clients/[id]">) {
  return (
    <main>
      <Suspense
        fallback={
          <>
            <div className="h-12 border-b" />
            <Skeleton className="mx-auto mt-8 h-48 max-w-3xl" />
          </>
        }
      >
        <ClientDetail params={params} />
      </Suspense>
    </main>
  );
}
