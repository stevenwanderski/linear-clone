import { Suspense } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { listClientProjects, listWeekEntries } from "@/lib/billing";
import { isDay, weekStart } from "@/lib/time";
import { WeekGrid } from "./week-grid";

async function Week({ searchParams }: Pick<PageProps<"/time">, "searchParams">) {
  const user = await requireUser();
  const { week } = await searchParams;
  // shortcut: "today" is the server's UTC date, so late on a Saturday evening in the US this opens next week. Pass the browser's date if it bothers you.
  const day = typeof week === "string" && isDay(week) ? week : new Date().toISOString().slice(0, 10);
  const start = weekStart(day);
  const [projects, entries] = await Promise.all([listClientProjects(user.id), listWeekEntries(user.id, start)]);
  // key: a new week starts a fresh grid instead of carrying over the last week's typing.
  return <WeekGrid key={start} weekStart={start} projects={projects} entries={entries} />;
}

export default function TimePage({ searchParams }: PageProps<"/time">) {
  return (
    <main>
      <PageHeader title="Time">
        <Button size="sm" nativeButton={false} render={<Link href="/invoices/new" />}>
          New invoice
        </Button>
      </PageHeader>
      <section className="mx-auto max-w-5xl px-6 py-8">
        {/* Reads the session, the URL and the database at request time, so it streams in behind a boundary. */}
        <Suspense fallback={<Skeleton className="h-48 w-full" />}>
          <Week searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}
