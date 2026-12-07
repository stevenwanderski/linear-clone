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
    expect(await billing.deleteClient(bob, acme.id)).toBe(false);
    expect((await billing.listClients(alice))[0].name).toBe("Acme");
  });

  test("a malformed id is not found", async () => {
    expect(await billing.updateClient(alice, "nope", { name: "x", ...contact })).toBeNull();
    expect(await billing.deleteClient(alice, "nope")).toBe(false);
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
    expect(await billing.deleteClient(alice, temp.id)).toBe(true);
    expect((await billing.listClientProjects(alice)).map((p) => p.name)).toEqual(["Website"]);
  });
});

describe("time entries", () => {
  const day = "2026-11-30"; // a Monday in the week of 2026-11-29

  test("saving writes, overwrites and clears cells", async () => {
    expect(await billing.saveTimeEntries(alice, [{ clientProjectId: site.id, date: day, minutes: 90 }])).toBe(true);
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
    expect(await billing.saveTimeEntries(bob, [{ clientProjectId: site.id, date: day, minutes: 60 }])).toBe(false);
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
    ).toBe(false);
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

test("a client needs a contact name and a valid email", async () => {
  await expect(billing.createClient(alice, { name: "X", contactName: "", email: "pat@example.com" })).rejects.toThrow();
  await expect(billing.createClient(alice, { name: "X", contactName: "Pat", email: "not an email" })).rejects.toThrow();
  const c = await billing.createClient(alice, { name: "Contacted", contactName: "Pat Lee", email: "pat@lee.com" });
  expect(c).toMatchObject({ contactName: "Pat Lee", email: "pat@lee.com" });
  await billing.deleteClient(alice, c.id);
});
