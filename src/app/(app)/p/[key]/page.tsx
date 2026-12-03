import { Suspense } from "react";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getProject, listIssues } from "@/lib/issues";
import { statusLabels } from "@/lib/labels";
import { ListSkeleton } from "../../issue-groups";
import { IssueList, type Issue } from "./issue-list";

async function ProjectIssues({ params, searchParams }: Pick<PageProps<"/p/[key]">, "params" | "searchParams">) {
  const user = await requireUser();
  const project = await getProject(user.id, (await params).key);
  if (!project) notFound();
  const issues = await listIssues(user.id, { projectKey: project.key });
  const view = (await searchParams).view === "board" ? "board" : "list";
  // Read on the server so hidden statuses never flash in. Unknown values are dropped.
  const hidden = ((await cookies()).get("hidden-statuses")?.value ?? "").split(",").filter((s) => s in statusLabels);

  return <IssueList project={{ key: project.key, name: project.name, color: project.color }} issues={issues} view={view} hidden={hidden as Issue["status"][]} />;
}

// The project key comes from the URL, which is only known at request time, so the content streams in.
export default function ProjectPage({ params, searchParams }: PageProps<"/p/[key]">) {
  return (
    <main>
      <Suspense
        fallback={
          <>
            <div className="h-12 border-b" />
            <ListSkeleton />
          </>
        }
      >
        <ProjectIssues params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
