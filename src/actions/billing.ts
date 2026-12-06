"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth";
import { z } from "zod";
import {
  clientInput,
  clientProjectInput,
  createClient,
  createClientProject,
  deleteClient,
  deleteClientProject,
  saveTimeEntries,
  timeCellInput,
  updateClient,
  updateClientProject,
} from "@/lib/billing";

type Result = Promise<{ error?: string }>;

// "150" or "150.50" dollars -> cents. Blank or not a number becomes NaN, which the schema rejects.
const toCents = (rate: string) => (rate.trim() === "" ? NaN : Math.round(Number(rate) * 100));

export async function createClientAction(fields: { name: string }): Result {
  const user = await requireUser();
  const input = clientInput.safeParse(fields);
  if (!input.success) return { error: input.error.issues[0].message };
  await createClient(user.id, input.data);
  refresh();
  return {};
}

export async function updateClientAction(id: string, fields: { name: string }): Result {
  const user = await requireUser();
  const input = clientInput.safeParse(fields);
  if (!input.success) return { error: input.error.issues[0].message };
  if (!(await updateClient(user.id, id, input.data))) return { error: "Client not found" };
  refresh();
  return {};
}

export async function deleteClientAction(id: string): Result {
  const user = await requireUser();
  if (!(await deleteClient(user.id, id))) return { error: "Client not found" };
  refresh();
  return {};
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
