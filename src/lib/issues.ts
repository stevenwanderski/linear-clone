import { z } from "zod";
import { and, asc, eq, getTableColumns, notInArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { issues, issueStatus, projects } from "@/db/schema";
import { projectColors, type ProjectColor } from "./labels";

// "WEB-42" (any case, extra spaces ok) -> { key: "WEB", number: 42 }. Returns null if it isn't a ref.
export function parseRef(ref: string) {
  const match = /^([A-Z][A-Z0-9]*)-([1-9]\d*)$/i.exec(ref.trim());
  if (!match) return null;
  return { key: match[1].toUpperCase(), number: Number(match[2]) };
}

const projectKey = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z][A-Z0-9]{1,9}$/, "Key must be 2-10 letters or digits, starting with a letter");

const issueFields = {
  title: z.string().trim().min(1, "Title is required").max(200),
  description: z.string(),
  status: z.enum(issueStatus.enumValues),
};

export const createProjectInput = z.object({
  key: projectKey,
  name: z.string().trim().min(1, "Name is required").max(100),
  description: z.string().optional(),
  color: z.enum(Object.keys(projectColors) as [ProjectColor, ...ProjectColor[]]).optional(),
});

// The key stays fixed: it is part of every issue ref and URL.
export const updateProjectInput = createProjectInput.pick({ name: true, color: true });

export const createIssueInput = z.object({
  projectKey,
  ...issueFields,
  description: issueFields.description.optional(),
  status: issueFields.status.optional(),
});

// Every field optional: only the ones you pass get changed. sortOrder is the position within a status column.
export const updateIssueInput = z.object({ ...issueFields, sortOrder: z.number().finite() }).partial();

// Issue columns plus the project's key (to show "WEB-42"), name and color.
const issueWithKey = {
  ...getTableColumns(issues),
  projectKey: projects.key,
  projectName: projects.name,
  projectColor: projects.color,
};

// Every function below takes the signed-in user's id and only touches that user's projects and their issues.
// Asking for someone else's "WEB-42" looks exactly like asking for one that doesn't exist.
const ownedBy = (userId: string) => eq(projects.ownerId, userId);

// The project id for a key, as a subquery: lets one statement work by "WEB" instead of a UUID.
const projectIdFor = (userId: string, key: string) =>
  db.select({ id: projects.id }).from(projects).where(and(ownedBy(userId), eq(projects.key, key)));

// Returns null if this user already has a project with that key.
export async function createProject(userId: string, input: z.input<typeof createProjectInput>) {
  const data = createProjectInput.parse(input);
  const [project] = await db
    .insert(projects)
    .values({ ...data, ownerId: userId })
    .onConflictDoNothing({ target: [projects.ownerId, projects.key] })
    .returning();
  return project ?? null;
}

// Returns null if no project has that key.
export async function updateProject(userId: string, key: string, input: z.input<typeof updateProjectInput>) {
  const data = updateProjectInput.parse(input);
  const [project] = await db
    .update(projects)
    .set(data)
    .where(and(ownedBy(userId), eq(projects.key, key.toUpperCase())))
    .returning();
  return project ?? null;
}

// Deletes the project and, through the issues table's ON DELETE CASCADE, every issue in it.
// Returns false if this user has no project with that key.
export async function deleteProject(userId: string, key: string) {
  const deleted = await db
    .delete(projects)
    .where(and(ownedBy(userId), eq(projects.key, key.toUpperCase())))
    .returning({ id: projects.id });
  return deleted.length > 0;
}

export async function createIssue(userId: string, input: z.input<typeof createIssueInput>) {
  const { projectKey, ...data } = createIssueInput.parse(input);

  // The UPDATE locks the project row until the transaction ends, so two issues created at once can't get the same number.
  const id = await db.transaction(async (tx) => {
    const [project] = await tx
      .update(projects)
      .set({ issueCounter: sql`${projects.issueCounter} + 1` })
      .where(and(eq(projects.key, projectKey), eq(projects.ownerId, userId)))
      .returning({ id: projects.id, number: projects.issueCounter });
    if (!project) throw new Error(`Project ${projectKey} not found`);

    const [issue] = await tx
      .insert(issues)
      .values({
        projectId: project.id,
        number: project.number,
        title: data.title,
        description: data.description ?? "",
        status: data.status ?? "backlog",
        creatorId: userId,
        sortOrder: project.number, // new issues go to the bottom of their column
      })
      .returning({ id: issues.id });
    return issue.id;
  });

  const [issue] = await db
    .select(issueWithKey)
    .from(issues)
    .innerJoin(projects, eq(issues.projectId, projects.id))
    .where(eq(issues.id, id));
  return issue;
}

// Returns null if the ref is malformed or no such issue exists.
export async function getIssue(userId: string, ref: string) {
  const parsed = parseRef(ref);
  if (!parsed) return null;
  const [issue] = await db
    .select(issueWithKey)
    .from(issues)
    .innerJoin(projects, eq(issues.projectId, projects.id))
    .where(and(ownedBy(userId), eq(projects.key, parsed.key), eq(issues.number, parsed.number)));
  return issue ?? null;
}

export async function updateIssue(userId: string, ref: string, input: z.input<typeof updateIssueInput>) {
  const parsed = parseRef(ref);
  if (!parsed) return null;
  const data = updateIssueInput.parse(input);
  if (Object.keys(data).length > 0) {
    await db
      .update(issues)
      .set(data)
      .where(and(eq(issues.projectId, projectIdFor(userId, parsed.key)), eq(issues.number, parsed.number)));
  }
  return getIssue(userId, ref);
}

// Returns false if the ref is malformed or no such issue exists. Its number is not reused.
export async function deleteIssue(userId: string, ref: string) {
  const parsed = parseRef(ref);
  if (!parsed) return false;
  const deleted = await db
    .delete(issues)
    .where(and(eq(issues.projectId, projectIdFor(userId, parsed.key)), eq(issues.number, parsed.number)))
    .returning({ id: issues.id });
  return deleted.length > 0;
}

// `openOnly` leaves out Done and Canceled.
export async function listIssues(
  userId: string,
  filter: { projectKey?: string; status?: string; openOnly?: boolean } = {},
) {
  const status = filter.status === undefined ? undefined : issueFields.status.parse(filter.status);
  return db
    .select(issueWithKey)
    .from(issues)
    .innerJoin(projects, eq(issues.projectId, projects.id))
    .where(
      and(
        ownedBy(userId),
        filter.projectKey ? eq(projects.key, filter.projectKey.toUpperCase()) : undefined,
        status ? eq(issues.status, status) : undefined,
        filter.openOnly ? notInArray(issues.status, ["done", "canceled"]) : undefined,
      ),
    )
    .orderBy(asc(issues.sortOrder), asc(issues.number));
}

export async function listProjects(userId: string) {
  return db
    .select({ id: projects.id, key: projects.key, name: projects.name, color: projects.color })
    .from(projects)
    .where(ownedBy(userId))
    .orderBy(asc(projects.name));
}

// Returns null if no project has this key.
export async function getProject(userId: string, key: string) {
  const [project] = await db.select().from(projects).where(and(ownedBy(userId), eq(projects.key, key.toUpperCase())));
  return project ?? null;
}
