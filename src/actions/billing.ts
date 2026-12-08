"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth";
import { formatInvoiceNumber, isDay } from "@/lib/time";
import { siteUrl } from "@/lib/brand";
import { sendEmail } from "@/lib/email";
import { invoiceEmailHtml, invoiceEmailText } from "@/lib/invoice-email";
import { z } from "zod";
import {
  billingSettingsInput,
  clientInput,
  clientProjectInput,
  createClient,
  createInvoice,
  deleteInvoice,
  getInvoice,
  listInvoices,
  markInvoiceSent,
  invoiceStatusInput,
  setInvoiceStatus,
  newInvoiceInput,
  previewInvoice,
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

// "150" or "150.50" dollars to cents. Blank or not a number becomes NaN, which the schema rejects.
const toCents = (rate: string) => (rate.trim() === "" ? NaN : Math.round(Number(rate) * 100));

type ClientFields = { name: string; contactName: string; email: string; address: string; rate: string };
// The client's rate is optional: blank means none.
const clientFields = ({ rate, ...rest }: ClientFields) => ({ ...rest, rateCents: rate.trim() === "" ? null : toCents(rate) });

export async function createClientAction(fields: ClientFields): Promise<{ id?: string; error?: string }> {
  const user = await requireUser();
  const input = clientInput.safeParse(clientFields(fields));
  if (!input.success) return { error: input.error.issues[0].message };
  const client = await createClient(user.id, input.data);
  return { id: client.id }; // the dialog navigates to the new client's page, which loads fresh
}

export async function updateClientAction(id: string, fields: ClientFields): Result {
  const user = await requireUser();
  const input = clientInput.safeParse(clientFields(fields));
  if (!input.success) return { error: input.error.issues[0].message };
  if (!(await updateClient(user.id, id, input.data))) return { error: "Client not found" };
  refresh();
  return {};
}

// Deletes the client, then goes to the list: the client's page no longer exists.
export async function deleteClientAction(id: string): Result {
  const user = await requireUser();
  const result = await deleteClient(user.id, id);
  if (result === "not-found") return { error: "Client not found" };
  if (result === "has-invoices") return { error: "This client has invoices, so it can't be deleted" };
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
  const result = await saveTimeEntries(user.id, input.data);
  if (result === "not-found") return { error: "Client project not found" };
  if (result === "invoiced") return { error: "Some of this time is already on an invoice, so it can't change" };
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

// Invoices issued in the range (optionally for one client), for the Reports page.
export async function reportInvoicesAction(start: string, end: string, clientId: string | null) {
  const user = await requireUser();
  return listInvoices(user.id, { start, end, clientId });
}

// What the invoice would contain, for the live preview on the New invoice page.
export async function previewInvoiceAction(clientId: string, periodStart: string, periodEnd: string) {
  const user = await requireUser();
  return previewInvoice(user.id, clientId, periodStart, periodEnd);
}

export async function createInvoiceAction(fields: {
  clientId: string;
  periodStart: string;
  periodEnd: string;
  issueDate: string;
  notes: string;
  fees: { description: string; amount: string }[];
}): Promise<{ id?: string; error?: string }> {
  const user = await requireUser();
  const fees = fields.fees.map((f) => ({ description: f.description, amountCents: toCents(f.amount) }));
  const input = newInvoiceInput.safeParse({ ...fields, fees });
  if (!input.success) return { error: input.error.issues[0].message };
  const result = await createInvoice(user.id, input.data);
  if ("id" in result) return { id: result.id };
  if (result.error === "no-time") return { error: "No unbilled time for this client in that period. Add a flat fee or pick another period." };
  if (result.error === "number-taken")
    return { error: `Invoice ${formatInvoiceNumber(result.number!)} already exists. Change the next invoice number in Settings.` };
  return { error: "Client not found" };
}

export async function setInvoiceStatusAction(id: string, status: string, paidDate?: string): Result {
  const user = await requireUser();
  const input = invoiceStatusInput.safeParse(status);
  if (!input.success) return { error: "Unknown status" };
  if (input.data === "paid" && !(paidDate && isDay(paidDate))) return { error: "Pick the date you were paid" };
  if (!(await setInvoiceStatus(user.id, id, input.data, paidDate))) return { error: "Invoice not found" };
  refresh();
  return {};
}

// Deletes the invoice, freeing its time, then goes to the list: the invoice's page no longer exists.
export async function deleteInvoiceAction(id: string): Result {
  const user = await requireUser();
  if (!(await deleteInvoice(user.id, id))) return { error: "Invoice not found" };
  redirect("/invoices");
}

const sendInvoiceInput = z.object({
  subject: z.string().trim().min(1, "Subject is required").max(200),
  message: z.string().trim().max(5000),
});

// Emails the client a link to the invoice, then marks a draft as sent. Replies go to the signed-in user.
// `caughtBy`: where a test send went instead of the client (see src/lib/email.ts).
export async function sendInvoiceAction(id: string, fields: { subject: string; message: string }): Promise<{ error?: string; caughtBy?: string }> {
  const user = await requireUser();
  const input = sendInvoiceInput.safeParse(fields);
  if (!input.success) return { error: input.error.issues[0].message };
  const invoice = await getInvoice(user.id, id);
  if (!invoice) return { error: "Invoice not found" };
  if (!invoice.clientEmail) return { error: "This invoice has no client email. Add one to the client, then create the invoice again." };

  const fromName = invoice.businessName || user.name;
  const email = { fromName, message: input.data.message, number: invoice.number, totalCents: invoice.totalCents, dueDate: invoice.dueDate, url: `${siteUrl}/i/${invoice.publicToken}` };
  const { error, caughtBy } = await sendEmail({
    fromName,
    to: invoice.clientEmail,
    replyTo: user.email,
    subject: input.data.subject,
    text: invoiceEmailText(email),
    html: invoiceEmailHtml(email),
  });
  if (error) return { error };

  await markInvoiceSent(user.id, invoice.id);
  refresh();
  return { caughtBy };
}
