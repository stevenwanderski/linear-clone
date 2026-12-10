import { z } from "zod";
import { and, asc, between, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { billingSettings, clientProjects, clients, invoiceLines, invoices, invoiceStatus, timeEntries } from "@/db/schema";
import { addDays, isDay } from "./time";

export const clientInput = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  contactName: z.string().trim().min(1, "Contact name is required").max(100),
  email: z.email("Enter a valid email").max(254),
  address: z.string().trim().max(500).optional(),
  rateCents: z.number({ error: "Rate must be a number" }).int().min(0, "Rate can't be negative").nullable().optional(),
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

// Deletes the client and, through ON DELETE CASCADE, its client projects and their time.
// Refuses if the client has invoices: those must never disappear.
export async function deleteClient(userId: string, id: string): Promise<"deleted" | "not-found" | "has-invoices"> {
  if (!isId(id)) return "not-found";
  const [invoice] = await db.select({ id: invoices.id }).from(invoices).where(and(eq(invoices.ownerId, userId), eq(invoices.clientId, id))).limit(1);
  if (invoice) return "has-invoices";
  const deleted = await db
    .delete(clients)
    .where(and(ownedBy(userId), eq(clients.id, id)))
    .returning({ id: clients.id });
  return deleted.length > 0 ? "deleted" : "not-found";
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
      invoiced: isNotNull(timeEntries.invoiceId).mapWith(Boolean),
    })
    .from(timeEntries)
    .innerJoin(clientProjects, eq(timeEntries.clientProjectId, clientProjects.id))
    .innerJoin(clients, eq(clientProjects.clientId, clients.id))
    .where(and(ownedBy(userId), between(timeEntries.date, weekStart, addDays(weekStart, 6))));
}

// Total time not yet on an invoice, per client (clients with none are left out).
export async function listUnbilledTime(userId: string) {
  return db
    .select({ clientId: clients.id, clientName: clients.name, minutes: sql`sum(${timeEntries.minutes})`.mapWith(Number) })
    .from(timeEntries)
    .innerJoin(clientProjects, eq(timeEntries.clientProjectId, clientProjects.id))
    .innerJoin(clients, eq(clientProjects.clientId, clients.id))
    .where(and(ownedBy(userId), isNull(timeEntries.invoiceId)))
    .groupBy(clients.id)
    .orderBy(asc(clients.name));
}

// Saves grid cells: a cell with minutes is written (replacing what was there), a 0 cell is deleted.
// All or nothing: saves nothing if any cell names a client project this user doesn't own ("not-found"),
// or would change time that's already on an invoice ("invoiced").
export async function saveTimeEntries(userId: string, input: z.input<typeof timeCellInput>[]): Promise<"saved" | "not-found" | "invoiced"> {
  const cells = z.array(timeCellInput).max(500).parse(input);
  if (cells.length === 0) return "saved";
  const ids = [...new Set(cells.map((c) => c.clientProjectId))];
  const owned = await db
    .select({ id: clientProjects.id })
    .from(clientProjects)
    .where(and(inArray(clientProjects.id, ids), inArray(clientProjects.clientId, ownedClientIds(userId))));
  if (owned.length !== ids.length) return "not-found";

  const billed = await db
    .select({ clientProjectId: timeEntries.clientProjectId, date: timeEntries.date })
    .from(timeEntries)
    .where(and(inArray(timeEntries.clientProjectId, ids), isNotNull(timeEntries.invoiceId)));
  const billedKeys = new Set(billed.map((e) => `${e.clientProjectId}|${e.date}`));
  if (cells.some((c) => billedKeys.has(`${c.clientProjectId}|${c.date}`))) return "invoiced";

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
  return "saved";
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

export const newInvoiceInput = z
  .object({
    clientId: z.uuid(),
    periodStart: z.string().refine(isDay, "Invalid start date"),
    periodEnd: z.string().refine(isDay, "Invalid end date"),
    issueDate: z.string().refine(isDay, "Invalid issue date"), // from the browser, so it's the user's own "today"
    notes: z.string().trim().max(2000),
    fees: z
      .array(
        z.object({
          description: z.string().trim().min(1, "Each flat fee needs a description").max(200),
          amountCents: z.number({ error: "Each flat fee needs an amount" }).int().min(0, "A flat fee can't be negative"),
        }),
      )
      .max(50)
      .default([]),
  })
  .refine((i) => i.periodStart <= i.periodEnd, "The period's start must be on or before its end");

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// The client's unbilled time in the period, one line per project: hours times the project's current rate.
// Runs inside createInvoice's transaction (locking the rows it reads), or on its own for the preview.
async function unbilledLines(q: typeof db | Tx, userId: string, clientId: string, start: string, end: string, lock = false) {
  const query = q
    .select({ id: timeEntries.id, minutes: timeEntries.minutes, projectId: clientProjects.id, projectName: clientProjects.name, rateCents: clientProjects.rateCents })
    .from(timeEntries)
    .innerJoin(clientProjects, eq(timeEntries.clientProjectId, clientProjects.id))
    .innerJoin(clients, eq(clientProjects.clientId, clients.id))
    .where(and(ownedBy(userId), eq(clients.id, clientId), between(timeEntries.date, start, end), isNull(timeEntries.invoiceId)))
    .orderBy(asc(clientProjects.name));
  const entries = lock ? await query.for("update", { of: timeEntries }) : await query;

  const lines = new Map<string, { description: string; minutes: number; rateCents: number; amountCents: number }>();
  for (const e of entries) {
    const line = lines.get(e.projectId) ?? { description: e.projectName, minutes: 0, rateCents: e.rateCents, amountCents: 0 };
    line.minutes += e.minutes;
    lines.set(e.projectId, line);
  }
  for (const line of lines.values()) line.amountCents = Math.round((line.minutes * line.rateCents) / 60);
  return { entryIds: entries.map((e) => e.id), lines: [...lines.values()] };
}

// What an invoice for this client and period would contain, without creating it.
export async function previewInvoice(userId: string, clientId: string, start: string, end: string) {
  if (!isId(clientId) || !isDay(start) || !isDay(end)) return [];
  return (await unbilledLines(db, userId, clientId, start, end)).lines;
}

// Creates the invoice from the client's unbilled time in the period plus any flat fees, and marks that time as billed.
// The number comes from Settings' "next invoice number", which then goes up by one.
export async function createInvoice(
  userId: string,
  input: z.input<typeof newInvoiceInput>,
): Promise<{ id: string } | { error: "client-not-found" | "no-time" | "number-taken"; number?: number }> {
  const data = newInvoiceInput.parse(input);
  return db.transaction(async (tx) => {
    const [client] = await tx.select().from(clients).where(and(ownedBy(userId), eq(clients.id, data.clientId)));
    if (!client) return { error: "client-not-found" as const };

    const unbilled = await unbilledLines(tx, userId, client.id, data.periodStart, data.periodEnd, true);
    const lines = [...unbilled.lines, ...data.fees.map((f) => ({ ...f, minutes: null, rateCents: null }))];
    if (lines.length === 0) return { error: "no-time" as const };

    // Lock this user's settings row (creating it with defaults if needed) so two invoices created at once
    // queue up here and get different numbers.
    await tx.insert(billingSettings).values({ userId }).onConflictDoNothing();
    const [settings] = await tx.select().from(billingSettings).where(eq(billingSettings.userId, userId)).for("update");
    const number = settings.nextInvoiceNumber;
    // Settings let you set the next number by hand, so it could point at one you've already used.
    const [taken] = await tx.select({ id: invoices.id }).from(invoices).where(and(eq(invoices.ownerId, userId), eq(invoices.number, number)));
    if (taken) return { error: "number-taken" as const, number };
    await tx.update(billingSettings).set({ nextInvoiceNumber: number + 1 }).where(eq(billingSettings.userId, userId));

    const [invoice] = await tx
      .insert(invoices)
      .values({
        ownerId: userId,
        clientId: client.id,
        number,
        issueDate: data.issueDate,
        dueDate: addDays(data.issueDate, settings.termsDays),
        periodStart: data.periodStart,
        periodEnd: data.periodEnd,
        businessName: settings.businessName,
        businessAddress: settings.businessAddress,
        clientName: client.name,
        clientContactName: client.contactName,
        clientEmail: client.email,
        clientAddress: client.address,
        notes: data.notes,
        totalCents: lines.reduce((sum, l) => sum + l.amountCents, 0),
      })
      .returning({ id: invoices.id });
    await tx.insert(invoiceLines).values(lines.map((l) => ({ ...l, invoiceId: invoice.id })));
    if (unbilled.entryIds.length) await tx.update(timeEntries).set({ invoiceId: invoice.id }).where(inArray(timeEntries.id, unbilled.entryIds));
    return { id: invoice.id };
  });
}

// The invoice and its lines, or null if this user has no such invoice.
export async function getInvoice(userId: string, id: string) {
  if (!isId(id)) return null;
  const [invoice] = await db.select().from(invoices).where(and(eq(invoices.ownerId, userId), eq(invoices.id, id)));
  if (!invoice) return null;
  const lines = await db.select().from(invoiceLines).where(eq(invoiceLines.invoiceId, id)).orderBy(asc(invoiceLines.description));
  return { ...invoice, lines };
}

// Newest number first. The report narrows it to invoices issued in a date range, optionally for one client.
export async function listInvoices(userId: string, filter?: { start: string; end: string; clientId?: string | null }) {
  if (filter && (!isDay(filter.start) || !isDay(filter.end) || (filter.clientId && !isId(filter.clientId)))) return [];
  return db
    .select({
      id: invoices.id,
      number: invoices.number,
      clientId: invoices.clientId,
      clientName: invoices.clientName,
      issueDate: invoices.issueDate,
      dueDate: invoices.dueDate,
      status: invoices.status,
      viewedAt: invoices.viewedAt,
      paidDate: invoices.paidDate,
      totalCents: invoices.totalCents,
    })
    .from(invoices)
    .where(
      and(
        eq(invoices.ownerId, userId),
        filter && between(invoices.issueDate, filter.start, filter.end),
        filter?.clientId ? eq(invoices.clientId, filter.clientId) : undefined,
      ),
    )
    .orderBy(desc(invoices.number));
}

export const invoiceStatusInput = z.enum(invoiceStatus.enumValues);

// Draft, sent or paid: you set it by hand. Paid needs the day you were paid; any other status clears it.
// Returns false if this user has no such invoice.
export async function setInvoiceStatus(userId: string, id: string, status: z.input<typeof invoiceStatusInput>, paidDate?: string) {
  if (!isId(id)) return false;
  const next = invoiceStatusInput.parse(status);
  if (next === "paid" && !(paidDate && isDay(paidDate))) throw new Error("A paid invoice needs a valid paid date");
  const updated = await db
    .update(invoices)
    .set({ status: next, paidDate: next === "paid" ? paidDate : null })
    .where(and(eq(invoices.ownerId, userId), eq(invoices.id, id)))
    .returning({ id: invoices.id });
  return updated.length > 0;
}

// Deletes the invoice and its lines. Its time goes back to unbilled (time_entries.invoice_id is ON DELETE SET NULL),
// so it can be edited and invoiced again. The invoice number isn't reused. Returns false if not found.
export async function deleteInvoice(userId: string, id: string) {
  if (!isId(id)) return false;
  const deleted = await db
    .delete(invoices)
    .where(and(eq(invoices.ownerId, userId), eq(invoices.id, id)))
    .returning({ id: invoices.id });
  return deleted.length > 0;
}

// The invoice behind a public link, for anyone holding it: no user check, the token is the secret.
export async function getPublicInvoice(token: string) {
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const [invoice] = await db.select({ id: invoices.id, ownerId: invoices.ownerId }).from(invoices).where(eq(invoices.publicToken, token));
  return invoice ? getInvoice(invoice.ownerId, invoice.id) : null;
}

// After emailing it: a draft becomes sent. One already sent or paid keeps its status.
export async function markInvoiceSent(userId: string, id: string) {
  await db
    .update(invoices)
    .set({ status: "sent" })
    .where(and(eq(invoices.ownerId, userId), eq(invoices.id, id), eq(invoices.status, "draft")));
}

// The client opened the public link. Only the first view is kept.
export async function markInvoiceViewed(id: string) {
  await db.update(invoices).set({ viewedAt: new Date() }).where(and(eq(invoices.id, id), isNull(invoices.viewedAt)));
}
