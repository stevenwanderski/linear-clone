"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth";
import { z } from "zod";
import {
  billingSettingsInput,
  clientInput,
  clientProjectInput,
  createClient,
  createClientProject,
  deleteClient,
  deleteClientProject,
  saveBillingSettings,
  saveTimeEntries,
  timeCellInput,
  updateClient,
  updateClientProject,
} from "@/lib/billing";

type Result = Promise<{ error?: string }>;

// "150" or "150.50" dollars -> cents. Blank or not a number becomes NaN, which the schema rejects.
const toCents = (rate: string) => (rate.trim() === "" ? NaN : Math.round(Number(rate) * 100));

export async function createClientAction(fields: { name: string; contactName: string; email: string; address: string }): Promise<{ id?: string; error?: string }> {
  const user = await requireUser();
  const input = clientInput.safeParse(fields);
  if (!input.success) return { error: input.error.issues[0].message };
  const client = await createClient(user.id, input.data);
  return { id: client.id }; // the dialog navigates to the new client's page, which loads fresh
}

export async function updateClientAction(id: string, fields: { name: string; contactName: string; email: string; address: string }): Result {
  const user = await requireUser();
  const input = clientInput.safeParse(fields);
  if (!input.success) return { error: input.error.issues[0].message };
  if (!(await updateClient(user.id, id, input.data))) return { error: "Client not found" };
  refresh();
  return {};
}

// Deletes the client, then goes to the list: the client's page no longer exists.
export async function deleteClientAction(id: string): Result {
  const user = await requireUser();
  if (!(await deleteClient(user.id, id))) return { error: "Client not found" };
  redirect("/clients");
}

export async function createClientProjectAction(clientId: string, fields: { name: string; rate: string }): Result {
  const user = await requireUser();
  const input = clientProjectInput.safeParse({ name: fields.name, rateCents: toCents(fields.rate) });
  if (!input.success) return { error: input.error.issues[0].message };
  if (!(await createClientProject(user.id, clientId, input.data))) return { error: "Client not found" };
  refresh();
  return {};
}

export async function updateClientProjectAction(id: string, fields: { name: string; rate: string }): Result {
  const user = await requireUser();
  const input = clientProjectInput.safeParse({ name: fields.name, rateCents: toCents(fields.rate) });
  if (!input.success) return { error: input.error.issues[0].message };
  if (!(await updateClientProject(user.id, id, input.data))) return { error: "Client project not found" };
  refresh();
  return {};
}

export async function deleteClientProjectAction(id: string): Result {
  const user = await requireUser();
  if (!(await deleteClientProject(user.id, id))) return { error: "Client project not found" };
  refresh();
  return {};
}

export async function saveTimeAction(cells: { clientProjectId: string; date: string; minutes: number }[]): Result {
  const user = await requireUser();
  const input = z.array(timeCellInput).max(500).safeParse(cells);
  if (!input.success) return { error: input.error.issues[0].message };
  if (!(await saveTimeEntries(user.id, input.data))) return { error: "Client project not found" };
  refresh();
  return {};
}

// Numbers arrive as form text; blank or junk becomes NaN, which the schema rejects with a readable message.
export async function saveBillingSettingsAction(fields: {
  businessName: string;
  businessAddress: string;
  nextInvoiceNumber: string;
  termsDays: string;
  notes: string;
}): Result {
  const user = await requireUser();
  const toInt = (s: string) => (s.trim() === "" ? NaN : Number(s));
  const input = billingSettingsInput.safeParse({
    ...fields,
    nextInvoiceNumber: toInt(fields.nextInvoiceNumber),
    termsDays: toInt(fields.termsDays),
  });
  if (!input.success) return { error: input.error.issues[0].message };
  await saveBillingSettings(user.id, input.data);
  refresh();
  return {};
}
