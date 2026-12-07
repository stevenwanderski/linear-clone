import { z } from "zod";
import { and, asc, between, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { billingSettings, clientProjects, clients, timeEntries } from "@/db/schema";
import { addDays, isDay } from "./time";

export const clientInput = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  contactName: z.string().trim().min(1, "Contact name is required").max(100),
  email: z.email("Enter a valid email").max(254),
  address: z.string().trim().max(500).optional(),
});

export const billingSettingsInput = z.object({
  businessName: z.string().trim().max(100),
  businessAddress: z.string().trim().max(500),
  nextInvoiceNumber: z.number({ error: "Next invoice number must be a number" }).int().min(1, "Next invoice number must be at least 1").max(9_999_999),
  termsDays: z.number({ error: "Terms must be a number of days" }).int().min(0, "Terms can't be negative").max(365),
  notes: z.string().trim().max(2000),
});

export const clientProjectInput = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  rateCents: z.number({ error: "Rate must be a number" }).int().min(0, "Rate can't be negative"),
});

// One grid cell. 0 minutes means the cell was cleared.
export const timeCellInput = z.object({
  clientProjectId: z.uuid(),
  date: z.string().refine(isDay, "Invalid date"),
  minutes: z.number().int().min(0).max(24 * 60, "A day only has 24 hours"),
});

// Ids come from URLs and MCP calls; a malformed one is treated as not found instead of a Postgres error.
const isId = (id: string) => z.uuid().safeParse(id).success;

// Every function below takes the signed-in user's id and only touches that user's clients and their projects.
// Someone else's client looks exactly like one that doesn't exist.
const ownedBy = (userId: string) => eq(clients.ownerId, userId);
const ownedClientIds = (userId: string) => db.select({ id: clients.id }).from(clients).where(ownedBy(userId));

export async function listClients(userId: string) {
  return db.select().from(clients).where(ownedBy(userId)).orderBy(asc(clients.name));
}

// Returns null if this user has no such client.
export async function getClient(userId: string, id: string) {
  if (!isId(id)) return null;
  const [client] = await db.select().from(clients).where(and(ownedBy(userId), eq(clients.id, id)));
  return client ?? null;
}

export async function createClient(userId: string, input: z.input<typeof clientInput>) {
  const data = clientInput.parse(input);
  const [client] = await db
    .insert(clients)
    .values({ ...data, ownerId: userId })
    .returning();
  return client;
}

// Returns null if this user has no such client.
export async function updateClient(userId: string, id: string, input: z.input<typeof clientInput>) {
  if (!isId(id)) return null;
  const data = clientInput.parse(input);
  const [client] = await db
    .update(clients)
    .set(data)
    .where(and(ownedBy(userId), eq(clients.id, id)))
    .returning();
  return client ?? null;
}

// Deletes the client and, through ON DELETE CASCADE, its client projects. Returns false if not found.
export async function deleteClient(userId: string, id: string) {
  if (!isId(id)) return false;
  const deleted = await db
    .delete(clients)
    .where(and(ownedBy(userId), eq(clients.id, id)))
    .returning({ id: clients.id });
  return deleted.length > 0;
}

// Client projects with their client's name, sorted by client then project.
export async function listClientProjects(userId: string) {
  return db
    .select({
      id: clientProjects.id,
      clientId: clientProjects.clientId,
      clientName: clients.name,
      name: clientProjects.name,
      rateCents: clientProjects.rateCents,
    })
    .from(clientProjects)
    .innerJoin(clients, eq(clientProjects.clientId, clients.id))
    .where(ownedBy(userId))
    .orderBy(asc(clients.name), asc(clientProjects.name));
}

// Returns null if this user has no such client.
export async function createClientProject(
  userId: string,
  clientId: string,
  input: z.input<typeof clientProjectInput>,
) {
  if (!isId(clientId)) return null;
  const data = clientProjectInput.parse(input);
  const [client] = await db.select({ id: clients.id }).from(clients).where(and(ownedBy(userId), eq(clients.id, clientId)));
  if (!client) return null;
  const [project] = await db
    .insert(clientProjects)
    .values({ ...data, clientId })
    .returning();
  return project;
}

// Returns null if this user has no such client project.
export async function updateClientProject(userId: string, id: string, input: z.input<typeof clientProjectInput>) {
  if (!isId(id)) return null;
  const data = clientProjectInput.parse(input);
  const [project] = await db
    .update(clientProjects)
    .set(data)
    .where(and(eq(clientProjects.id, id), inArray(clientProjects.clientId, ownedClientIds(userId))))
    .returning();
  return project ?? null;
}

// Returns false if this user has no such client project.
export async function deleteClientProject(userId: string, id: string) {
  if (!isId(id)) return false;
  const deleted = await db
    .delete(clientProjects)
    .where(and(eq(clientProjects.id, id), inArray(clientProjects.clientId, ownedClientIds(userId))))
    .returning({ id: clientProjects.id });
  return deleted.length > 0;
}

// This user's entries in the 7 days starting at `weekStart`.
export async function listWeekEntries(userId: string, weekStart: string) {
  return db
    .select({
      clientProjectId: timeEntries.clientProjectId,
      date: timeEntries.date,
      minutes: timeEntries.minutes,
    })
    .from(timeEntries)
    .innerJoin(clientProjects, eq(timeEntries.clientProjectId, clientProjects.id))
    .innerJoin(clients, eq(clientProjects.clientId, clients.id))
    .where(and(ownedBy(userId), between(timeEntries.date, weekStart, addDays(weekStart, 6))));
}

// Saves grid cells: a cell with minutes is written (replacing what was there), a 0 cell is deleted.
// All or nothing. Returns false, saving nothing, if any cell names a client project this user doesn't own.
export async function saveTimeEntries(userId: string, input: z.input<typeof timeCellInput>[]) {
  const cells = z.array(timeCellInput).max(500).parse(input);
  if (cells.length === 0) return true;
  const ids = [...new Set(cells.map((c) => c.clientProjectId))];
  const owned = await db
    .select({ id: clientProjects.id })
    .from(clientProjects)
    .where(and(inArray(clientProjects.id, ids), inArray(clientProjects.clientId, ownedClientIds(userId))));
  if (owned.length !== ids.length) return false;

  await db.transaction(async (tx) => {
    for (const { clientProjectId, date, minutes } of cells) {
      if (minutes === 0) {
        await tx
          .delete(timeEntries)
          .where(and(eq(timeEntries.clientProjectId, clientProjectId), eq(timeEntries.date, date)));
      } else {
        await tx
          .insert(timeEntries)
          .values({ clientProjectId, date, minutes })
          .onConflictDoUpdate({ target: [timeEntries.clientProjectId, timeEntries.date], set: { minutes } });
      }
    }
  });
  return true;
}

// The user's invoice settings, or the defaults if they've never saved any.
export async function getBillingSettings(userId: string) {
  const [row] = await db.select().from(billingSettings).where(eq(billingSettings.userId, userId));
  return row ?? { userId, businessName: "", businessAddress: "", nextInvoiceNumber: 1, termsDays: 30, notes: "" };
}

export async function saveBillingSettings(userId: string, input: z.input<typeof billingSettingsInput>) {
  const data = billingSettingsInput.parse(input);
  const [row] = await db
    .insert(billingSettings)
    .values({ ...data, userId })
    .onConflictDoUpdate({ target: billingSettings.userId, set: data })
    .returning();
  return row;
}
