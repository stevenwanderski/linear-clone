import { beforeAll, describe, expect, test, vi } from "vitest";

// Same setup as authorization.test.ts: an in-memory Postgres built from the real migrations.
vi.mock("@/db", async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const db = drizzle(new PGlite());
  await migrate(db, { migrationsFolder: "drizzle" });
  return { db };
});

const { db } = await import("@/db");
const { user } = await import("@/db/schema");
const billing = await import("./billing");

// Contact details every client needs; the tests below are about other fields.
const contact = { contactName: "Pat", email: "pat@example.com" };
const alice = "alice";
const bob = "bob";
let acme: { id: string };
let site: { id: string };

beforeAll(async () => {
  await db.insert(user).values([
    { id: alice, name: "Alice", email: "alice@example.com" },
    { id: bob, name: "Bob", email: "bob@example.com" },
  ]);
  acme = await billing.createClient(alice, { name: "Acme", ...contact });
  site = (await billing.createClientProject(alice, acme.id, { name: "Website", rateCents: 15000 }))!;
});

describe("clients", () => {
  test("each user lists only their own", async () => {
    expect((await billing.listClients(alice)).map((c) => c.name)).toEqual(["Acme"]);
    expect(await billing.listClients(bob)).toEqual([]);
  });

  test("a user can't rename or delete someone else's client", async () => {
    expect(await billing.updateClient(bob, acme.id, { name: "Hacked", ...contact })).toBeNull();
    expect(await billing.deleteClient(bob, acme.id)).toBe("not-found");
    expect((await billing.listClients(alice))[0].name).toBe("Acme");
  });

  test("a malformed id is not found", async () => {
    expect(await billing.updateClient(alice, "nope", { name: "x", ...contact })).toBeNull();
    expect(await billing.deleteClient(alice, "nope")).toBe("not-found");
  });
});

describe("client projects", () => {
  test("each user lists only their own, with the client's name", async () => {
    expect(await billing.listClientProjects(alice)).toMatchObject([{ clientName: "Acme", name: "Website", rateCents: 15000 }]);
    expect(await billing.listClientProjects(bob)).toEqual([]);
  });

  test("a user can't add a project to someone else's client", async () => {
    expect(await billing.createClientProject(bob, acme.id, { name: "Spam", rateCents: 1 })).toBeNull();
  });

  test("a user can't update or delete someone else's client project", async () => {
    expect(await billing.updateClientProject(bob, site.id, { name: "Hacked", rateCents: 0 })).toBeNull();
    expect(await billing.deleteClientProject(bob, site.id)).toBe(false);
    expect((await billing.listClientProjects(alice))[0]).toMatchObject({ name: "Website", rateCents: 15000 });
  });

  test("the rate must be whole cents, not negative", async () => {
    await expect(billing.createClientProject(alice, acme.id, { name: "x", rateCents: -1 })).rejects.toThrow();
    await expect(billing.createClientProject(alice, acme.id, { name: "x", rateCents: 1.5 })).rejects.toThrow();
  });

  test("deleting a client deletes its projects", async () => {
    const temp = await billing.createClient(alice, { name: "Temp", ...contact });
    await billing.createClientProject(alice, temp.id, { name: "Gone", rateCents: 100 });
    expect(await billing.deleteClient(alice, temp.id)).toBe("deleted");
    expect((await billing.listClientProjects(alice)).map((p) => p.name)).toEqual(["Website"]);
  });
});

describe("time entries", () => {
  const day = "2026-11-30"; // a Monday in the week of 2026-11-29

  test("saving writes, overwrites and clears cells", async () => {
    expect(await billing.saveTimeEntries(alice, [{ clientProjectId: site.id, date: day, minutes: 90 }])).toBe("saved");
    expect(await billing.listWeekEntries(alice, "2026-11-29")).toMatchObject([{ date: day, minutes: 90 }]);

    await billing.saveTimeEntries(alice, [{ clientProjectId: site.id, date: day, minutes: 120 }]);
    expect(await billing.listWeekEntries(alice, "2026-11-29")).toMatchObject([{ date: day, minutes: 120 }]);

    await billing.saveTimeEntries(alice, [{ clientProjectId: site.id, date: day, minutes: 0 }]);
    expect(await billing.listWeekEntries(alice, "2026-11-29")).toEqual([]);
  });

  test("a week holds only its own 7 days", async () => {
    await billing.saveTimeEntries(alice, [
      { clientProjectId: site.id, date: "2026-11-28", minutes: 60 }, // Saturday before
      { clientProjectId: site.id, date: "2026-12-05", minutes: 60 }, // Saturday, last day
      { clientProjectId: site.id, date: "2026-12-06", minutes: 60 }, // next Sunday
    ]);
    expect((await billing.listWeekEntries(alice, "2026-11-29")).map((e) => e.date)).toEqual(["2026-12-05"]);
  });

  test("a user can't log time to someone else's project, or see theirs", async () => {
    expect(await billing.saveTimeEntries(bob, [{ clientProjectId: site.id, date: day, minutes: 60 }])).toBe("not-found");
    expect(await billing.listWeekEntries(bob, "2026-11-29")).toEqual([]);
  });

  test("one bad cell saves nothing", async () => {
    const bobs = await billing.createClient(bob, { name: "Bob Co", ...contact });
    const bobSite = (await billing.createClientProject(bob, bobs.id, { name: "Bob site", rateCents: 1 }))!;
    expect(
      await billing.saveTimeEntries(bob, [
        { clientProjectId: bobSite.id, date: day, minutes: 60 },
        { clientProjectId: site.id, date: day, minutes: 60 },
      ]),
    ).toBe("not-found");
    expect(await billing.listWeekEntries(bob, "2026-11-29")).toEqual([]);
  });

  test("rejects impossible days and durations", async () => {
    await expect(billing.saveTimeEntries(alice, [{ clientProjectId: site.id, date: "2026-02-30", minutes: 60 }])).rejects.toThrow();
    await expect(billing.saveTimeEntries(alice, [{ clientProjectId: site.id, date: day, minutes: 24 * 60 + 1 }])).rejects.toThrow();
  });
});

describe("billing settings", () => {
  test("defaults until saved, then each user has their own", async () => {
    expect(await billing.getBillingSettings(alice)).toMatchObject({ businessName: "", nextInvoiceNumber: 1, termsDays: 30 });
    await billing.saveBillingSettings(alice, { businessName: "Alice LLC", businessAddress: "1 Main St", nextInvoiceNumber: 124, termsDays: 15, notes: "Pay by ACH" });
    await billing.saveBillingSettings(alice, { businessName: "Alice Inc", businessAddress: "1 Main St", nextInvoiceNumber: 124, termsDays: 15, notes: "Pay by ACH" });
    expect(await billing.getBillingSettings(alice)).toMatchObject({ businessName: "Alice Inc", nextInvoiceNumber: 124, termsDays: 15 });
    expect(await billing.getBillingSettings(bob)).toMatchObject({ businessName: "", nextInvoiceNumber: 1 });
  });

  test("rejects a next invoice number below 1", async () => {
    await expect(
      billing.saveBillingSettings(alice, { businessName: "", businessAddress: "", nextInvoiceNumber: 0, termsDays: 30, notes: "" }),
    ).rejects.toThrow();
  });
});

test("a client keeps its address", async () => {
  const c = await billing.createClient(alice, { name: "Addressed", ...contact, address: "2 Oak Ave\nSpringfield" });
  expect(c.address).toBe("2 Oak Ave\nSpringfield");
  expect(await billing.updateClient(alice, c.id, { name: "Addressed", ...contact, address: "3 Elm" })).toMatchObject({ address: "3 Elm" });
  await billing.deleteClient(alice, c.id);
});

test("a client's hourly rate is optional", async () => {
  const c = await billing.createClient(alice, { name: "Rated", ...contact, rateCents: 12500 });
  expect(c.rateCents).toBe(12500);
  expect(await billing.updateClient(alice, c.id, { name: "Rated", ...contact, rateCents: null })).toMatchObject({ rateCents: null });
  await expect(billing.createClient(alice, { name: "X", ...contact, rateCents: -1 })).rejects.toThrow();
  expect((await billing.createClient(alice, { name: "Unrated", ...contact })).rateCents).toBeNull();
});

test("a client needs a contact name and a valid email", async () => {
  await expect(billing.createClient(alice, { name: "X", contactName: "", email: "pat@example.com" })).rejects.toThrow();
  await expect(billing.createClient(alice, { name: "X", contactName: "Pat", email: "not an email" })).rejects.toThrow();
  const c = await billing.createClient(alice, { name: "Contacted", contactName: "Pat Lee", email: "pat@lee.com" });
  expect(c).toMatchObject({ contactName: "Pat Lee", email: "pat@lee.com" });
  await billing.deleteClient(alice, c.id);
});

describe("invoices", () => {
  // Alice's own client for these tests, so earlier tests' time doesn't leak in.
  let client: { id: string };
  let design: { id: string };
  let dev: { id: string };
  const settings = { businessName: "Alice LLC", businessAddress: "1 Main St", termsDays: 15, notes: "" };

  beforeAll(async () => {
    client = await billing.createClient(alice, { name: "Billed Co", contactName: "Sam", email: "sam@billed.co", address: "5 Bill St" });
    design = (await billing.createClientProject(alice, client.id, { name: "Design", rateCents: 10000 }))!; // $100/h
    dev = (await billing.createClientProject(alice, client.id, { name: "Dev", rateCents: 15000 }))!; // $150/h
    await billing.saveBillingSettings(alice, { ...settings, nextInvoiceNumber: 200 });
    await billing.saveTimeEntries(alice, [
      { clientProjectId: dev.id, date: "2026-11-02", minutes: 90 },
      { clientProjectId: dev.id, date: "2026-11-03", minutes: 60 },
      { clientProjectId: design.id, date: "2026-11-03", minutes: 30 },
      { clientProjectId: dev.id, date: "2026-12-01", minutes: 60 }, // outside November
    ]);
  });

  const november = { periodStart: "2026-11-01", periodEnd: "2026-11-30", issueDate: "2026-12-01", notes: "Thanks" };

  test("the preview has one line per project: hours times rate", async () => {
    expect(await billing.previewInvoice(alice, client.id, "2026-11-01", "2026-11-30")).toEqual([
      { description: "Design", minutes: 30, rateCents: 10000, amountCents: 5000 },
      { description: "Dev", minutes: 150, rateCents: 15000, amountCents: 37500 },
    ]);
  });

  test("someone else can't invoice your client or see your invoice", async () => {
    expect(await billing.createInvoice(bob, { ...november, clientId: client.id })).toEqual({ error: "client-not-found" });
    expect(await billing.previewInvoice(bob, client.id, "2026-11-01", "2026-11-30")).toEqual([]);
  });

  test("creating one snapshots everything, takes the next number and bills the time", async () => {
    const created = await billing.createInvoice(alice, { ...november, clientId: client.id });
    if (!("id" in created)) throw new Error(`expected an invoice, got ${created.error}`);

    const invoice = await billing.getInvoice(alice, created.id);
    expect(invoice).toMatchObject({
      number: 200,
      status: "draft",
      issueDate: "2026-12-01",
      dueDate: "2026-12-16", // 15-day terms
      businessName: "Alice LLC",
      clientName: "Billed Co",
      clientEmail: "sam@billed.co",
      notes: "Thanks",
      totalCents: 42500,
    });
    expect(invoice!.lines.map((l) => l.description)).toEqual(["Design", "Dev"]);
    expect((await billing.getBillingSettings(alice)).nextInvoiceNumber).toBe(201);
    expect(await billing.getInvoice(bob, created.id)).toBeNull();

    // Editing the client later leaves the invoice alone.
    await billing.updateClient(alice, client.id, { name: "Renamed Co", contactName: "Sam", email: "sam@billed.co" });
    expect((await billing.getInvoice(alice, created.id))!.clientName).toBe("Billed Co");
  });

  test("billed time is locked and can't be invoiced twice", async () => {
    expect(await billing.previewInvoice(alice, client.id, "2026-11-01", "2026-11-30")).toEqual([]);
    expect(await billing.createInvoice(alice, { ...november, clientId: client.id })).toEqual({ error: "no-time" });

    expect(await billing.saveTimeEntries(alice, [{ clientProjectId: dev.id, date: "2026-11-02", minutes: 0 }])).toBe("invoiced");
    expect(await billing.saveTimeEntries(alice, [{ clientProjectId: dev.id, date: "2026-11-02", minutes: 30 }])).toBe("invoiced");
    const week = await billing.listWeekEntries(alice, "2026-11-01");
    expect(week.find((e) => e.date === "2026-11-02")).toMatchObject({ minutes: 90, invoiced: true });

    // Unbilled time is still editable.
    expect(await billing.saveTimeEntries(alice, [{ clientProjectId: dev.id, date: "2026-12-01", minutes: 120 }])).toBe("saved");
    expect((await billing.listWeekEntries(alice, "2026-11-29")).find((e) => e.date === "2026-12-01")).toMatchObject({ invoiced: false });
  });

  test("unbilled time is totaled per client and leaves out billed time", async () => {
    expect(await billing.listUnbilledTime(alice)).toContainEqual({ clientId: client.id, clientName: "Renamed Co", minutes: 120 });
    expect(await billing.listUnbilledTime(bob)).toEqual([]);
  });

  test("a next number that's already used is refused, and nothing changes", async () => {
    await billing.saveBillingSettings(alice, { ...settings, nextInvoiceNumber: 200 });
    const december = { periodStart: "2026-12-01", periodEnd: "2026-12-31", issueDate: "2027-01-01", notes: "", clientId: client.id };
    expect(await billing.createInvoice(alice, december)).toEqual({ error: "number-taken", number: 200 });
    expect((await billing.getBillingSettings(alice)).nextInvoiceNumber).toBe(200);
    expect(await billing.previewInvoice(alice, client.id, "2026-12-01", "2026-12-31")).toHaveLength(1); // still unbilled
  });

  test("the public link finds only its own invoice", async () => {
    const [listed] = await billing.listInvoices(alice);
    const invoice = (await billing.getInvoice(alice, listed.id))!;
    expect(invoice.publicToken).toMatch(/^[0-9a-f]{64}$/);
    expect((await billing.getPublicInvoice(invoice.publicToken))?.id).toBe(invoice.id);
    expect(await billing.getPublicInvoice("0".repeat(64))).toBeNull();
    expect(await billing.getPublicInvoice(invoice.id)).toBeNull(); // the id isn't the token
    expect(await billing.getPublicInvoice("")).toBeNull();
  });

  test("sending marks a draft as sent, but never undoes paid", async () => {
    const [listed] = await billing.listInvoices(alice);
    await billing.markInvoiceSent(bob, listed.id);
    expect((await billing.getInvoice(alice, listed.id))!.status).toBe("draft");
    await billing.markInvoiceSent(alice, listed.id);
    expect((await billing.getInvoice(alice, listed.id))!.status).toBe("sent");
    await billing.setInvoiceStatus(alice, listed.id, "paid", "2026-12-05");
    await billing.markInvoiceSent(alice, listed.id);
    expect(await billing.getInvoice(alice, listed.id)).toMatchObject({ status: "paid", paidDate: "2026-12-05" });
    await billing.setInvoiceStatus(alice, listed.id, "draft"); // later tests expect a draft
    expect((await billing.getInvoice(alice, listed.id))!.paidDate).toBeNull(); // un-paying clears the date
  });

  test("viewing keeps the first time only", async () => {
    const [listed] = await billing.listInvoices(alice);
    expect(listed.viewedAt).toBeNull();
    await billing.markInvoiceViewed(listed.id);
    const first = (await billing.getInvoice(alice, listed.id))!.viewedAt;
    expect(first).toBeInstanceOf(Date);
    await new Promise((r) => setTimeout(r, 5));
    await billing.markInvoiceViewed(listed.id);
    expect((await billing.getInvoice(alice, listed.id))!.viewedAt).toEqual(first);
  });

  test("a client with invoices can't be deleted", async () => {
    expect(await billing.deleteClient(alice, client.id)).toBe("has-invoices");
  });

  test("listing, status and deleting are limited to your own invoices", async () => {
    const [invoice] = await billing.listInvoices(alice);
    expect(invoice).toMatchObject({ number: 200, clientName: "Billed Co", status: "draft", totalCents: 42500 });
    expect(await billing.listInvoices(bob)).toEqual([]);

    expect(await billing.setInvoiceStatus(bob, invoice.id, "paid", "2026-12-05")).toBe(false);
    await expect(billing.setInvoiceStatus(alice, invoice.id, "paid")).rejects.toThrow(); // paid needs a date
    expect(await billing.deleteInvoice(bob, invoice.id)).toBe(false);
    expect(await billing.setInvoiceStatus(alice, invoice.id, "sent")).toBe(true);
    expect((await billing.getInvoice(alice, invoice.id))!.status).toBe("sent");
    await expect(billing.setInvoiceStatus(alice, invoice.id, "lost" as "paid")).rejects.toThrow();
  });

  test("the report filters by issue date and client", async () => {
    const report = (start: string, end: string, clientId?: string | null) => billing.listInvoices(alice, { start, end, clientId });
    expect(await report("2026-12-01", "2026-12-31")).toHaveLength(1);
    expect(await report("2026-12-01", "2026-12-31", client.id)).toHaveLength(1);
    expect(await report("2026-12-01", "2026-12-31", acme.id)).toEqual([]);
    expect(await report("2026-11-01", "2026-11-30")).toEqual([]);
    expect(await report("not-a-day", "2026-12-31")).toEqual([]);
    expect(await billing.listInvoices(bob, { start: "2026-01-01", end: "2026-12-31" })).toEqual([]);
  });

  test("deleting an invoice frees its time to be edited and invoiced again", async () => {
    const [invoice] = await billing.listInvoices(alice);
    expect(await billing.deleteInvoice(alice, invoice.id)).toBe(true);
    expect(await billing.getInvoice(alice, invoice.id)).toBeNull();
    expect((await billing.listWeekEntries(alice, "2026-11-01")).find((e) => e.date === "2026-11-02")).toMatchObject({ invoiced: false });
    expect(await billing.previewInvoice(alice, client.id, "2026-11-01", "2026-11-30")).toHaveLength(2);
    expect(await billing.deleteClient(alice, client.id)).toBe("deleted"); // no invoices left, so it can go
  });

  test("the period can't end before it starts", async () => {
    await expect(billing.createInvoice(alice, { ...november, clientId: client.id, periodStart: "2026-12-01" })).rejects.toThrow();
  });
});

test("flat fees go on the invoice alongside time, or on their own", async () => {
  const c = await billing.createClient(alice, { name: "Fee Co", ...contact });
  const p = (await billing.createClientProject(alice, c.id, { name: "Hourly", rateCents: 6000 }))!;
  await billing.saveTimeEntries(alice, [{ clientProjectId: p.id, date: "2026-10-05", minutes: 90 }]);
  const base = { clientId: c.id, issueDate: "2026-11-01", notes: "" };
  const created = await billing.createInvoice(alice, {
    ...base,
    periodStart: "2026-10-01",
    periodEnd: "2026-10-31",
    fees: [{ description: "Q4 maintenance", amountCents: 50000 }],
  });
  if (!("id" in created)) throw new Error(created.error);
  const invoice = (await billing.getInvoice(alice, created.id))!;
  expect(invoice.totalCents).toBe(59000);
  expect(invoice.lines).toMatchObject([
    { description: "Hourly", minutes: 90, rateCents: 6000, amountCents: 9000 },
    { description: "Q4 maintenance", minutes: null, rateCents: null, amountCents: 50000 },
  ]);

  // No time in the period: a fee alone still makes an invoice.
  const feeOnly = { ...base, periodStart: "2026-09-01", periodEnd: "2026-09-30" };
  expect(await billing.createInvoice(alice, feeOnly)).toEqual({ error: "no-time" });
  expect(await billing.createInvoice(alice, { ...feeOnly, fees: [{ description: "Setup", amountCents: 1000 }] })).toHaveProperty("id");
  await expect(billing.createInvoice(alice, { ...feeOnly, fees: [{ description: " ", amountCents: 1000 }] })).rejects.toThrow();
  await expect(billing.createInvoice(alice, { ...feeOnly, fees: [{ description: "Bad", amountCents: NaN }] })).rejects.toThrow();
});
