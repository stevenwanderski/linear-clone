"use client";

import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createInvoiceAction, previewInvoiceAction } from "@/actions/billing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { addDays, formatDuration, formatInvoiceNumber } from "@/lib/time";

type Fee = { description: string; amount: string }; // amount in dollars, as typed
type Line = { description: string; minutes: number; rateCents: number; amountCents: number };
type Props = { clients: { value: string; label: string }[]; nextNumber: number; defaultNotes: string };

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format;
// The browser's own date ("en-CA" formats as YYYY-MM-DD). The server has no idea what day it is for you.
const localToday = () => new Date().toLocaleDateString("en-CA");
const noSubscribe = () => () => {};
// First and last day of the month a YYYY-MM-DD date falls in. Day 28 + 4 always lands in the next month.
const monthOf = (day: string) => {
  const start = `${day.slice(0, 7)}-01`;
  return { start, end: addDays(`${addDays(`${day.slice(0, 7)}-28`, 4).slice(0, 7)}-01`, -1) };
};

// Waits for the browser's date: the server renders a placeholder, so the defaults never disagree with it.
export function NewInvoiceForm(props: Props) {
  const today = useSyncExternalStore(noSubscribe, localToday, () => null);
  return today ? <Form {...props} today={today} /> : <Skeleton className="h-64 w-full" />;
}

function Form({ clients, nextNumber, defaultNotes, today }: Props & { today: string }) {
  const router = useRouter();
  const thisMonth = monthOf(today);
  const lastMonth = monthOf(addDays(thisMonth.start, -1));
  const presets = [
    { label: "This month", ...thisMonth },
    { label: "Last month", ...lastMonth },
  ];
  const [clientId, setClientId] = useState<string | null>(null);
  // Defaults to last month, the usual thing to bill for.
  const [periodStart, setPeriodStart] = useState(lastMonth.start);
  const [periodEnd, setPeriodEnd] = useState(lastMonth.end);
  const [issueDate, setIssueDate] = useState(today);
  const [notes, setNotes] = useState(defaultNotes);
  const [lines, setLines] = useState<Line[] | null>(null); // null = not loaded yet
  const [fees, setFees] = useState<Fee[]>([]);
  const setFee = (i: number, change: Partial<Fee>) => setFees(fees.map((f, j) => (j === i ? { ...f, ...change } : f)));
  const [pending, startTransition] = useTransition();

  // Refreshes the preview whenever the client or period changes. `stale` drops answers that arrive out of order.
  useEffect(() => {
    if (!clientId || !periodStart || !periodEnd) return;
    let stale = false;
    previewInvoiceAction(clientId, periodStart, periodEnd)
      .then((next) => !stale && setLines(next))
      .catch(() => !stale && toast.error("Couldn't load the unbilled time. Try again."));
    return () => {
      stale = true;
      setLines(null);
    };
  }, [clientId, periodStart, periodEnd]);

  const total =
    (lines?.reduce((sum, l) => sum + l.amountCents, 0) ?? 0) + fees.reduce((sum, f) => sum + (Math.round(Number(f.amount) * 100) || 0), 0);

  function create() {
    if (!clientId) return void toast.error("Pick a client");
    startTransition(async () => {
      try {
        const { id, error } = await createInvoiceAction({ clientId, periodStart, periodEnd, issueDate, notes, fees });
        if (error) return void toast.error(error);
        router.push(`/invoices/${id}`);
      } catch {
        toast.error("Couldn't create the invoice. Try again.");
      }
    });
  }

  return (
    <div className="grid gap-6">
      <div className="grid gap-4 rounded-lg border p-4">
        <div className="grid gap-2">
          <Label>Client</Label>
          <Select items={clients} value={clientId} onValueChange={setClientId}>
            <SelectTrigger aria-label="Client" className="w-full">
              <SelectValue placeholder="Pick a client" />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              {clients.map((c) => (
                <SelectItem key={c.value} value={c.value}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Time period</span>
          {presets.map((p) => (
            <Button
              key={p.label}
              type="button"
              size="xs"
              variant={periodStart === p.start && periodEnd === p.end ? "secondary" : "ghost"}
              onClick={() => {
                setPeriodStart(p.start);
                setPeriodEnd(p.end);
              }}
            >
              {p.label}
            </Button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-4">
          <div className="grid gap-2">
            <Label htmlFor="period-start">Time from</Label>
            <Input id="period-start" type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="period-end">Time to</Label>
            <Input id="period-end" type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="issue-date">Issue date</Label>
            <Input id="issue-date" type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} required />
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="invoice-notes">Notes</Label>
          <Textarea id="invoice-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} placeholder="Payment instructions, thank-you note…" />
        </div>
      </div>

      <div className="grid gap-3">
        <h2 className="text-base font-semibold">Invoice {formatInvoiceNumber(nextNumber)}</h2>
        <div className="overflow-hidden rounded-lg border">
          <table className="w-full text-[13px]">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Project</th>
                <th className="px-4 py-2 text-right font-medium">Hours</th>
                <th className="px-4 py-2 text-right font-medium">Rate</th>
                <th className="px-4 py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {!clientId ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">
                    Pick a client to see its unbilled time.
                  </td>
                </tr>
              ) : lines === null ? (
                <tr>
                  <td colSpan={4} className="px-4 py-3">
                    <Skeleton className="h-4 w-full" />
                  </td>
                </tr>
              ) : lines.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">
                    No unbilled time for this client in that period.
                  </td>
                </tr>
              ) : (
                lines.map((l, i) => (
                  <tr key={i}>
                    <td className="px-4 py-2">{l.description}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{formatDuration(l.minutes)}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{money(l.rateCents / 100)}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{money(l.amountCents / 100)}</td>
                  </tr>
                ))
              )}
              {fees.map((f, i) => (
                <tr key={`fee-${i}`}>
                  <td className="px-4 py-1.5">
                    <Input aria-label="Flat fee description" value={f.description} onChange={(e) => setFee(i, { description: e.target.value })} maxLength={200} placeholder="Flat fee description" />
                  </td>
                  <td colSpan={2} className="px-4 py-1.5 text-right">
                    <Button type="button" size="xs" variant="ghost" onClick={() => setFees(fees.filter((_, j) => j !== i))}>
                      Remove
                    </Button>
                  </td>
                  <td className="px-4 py-1.5">
                    <Input aria-label="Flat fee amount" type="number" min="0" step="0.01" inputMode="decimal" value={f.amount} onChange={(e) => setFee(i, { amount: e.target.value })} placeholder="0.00" className="ml-auto w-28 text-right" />
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t bg-muted/50 font-medium">
              <tr>
                <td colSpan={3} className="px-4 py-2 text-right">
                  Total
                </td>
                <td className="px-4 py-2 text-right tabular-nums">{money(total / 100)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div className="flex justify-between">
        <Button type="button" variant="outline" onClick={() => setFees([...fees, { description: "", amount: "" }])} disabled={!clientId}>
          Add flat fee
        </Button>
        <Button onClick={create} disabled={pending || lines === null || lines.length + fees.length === 0}>
          {pending ? "Creating…" : "Create invoice"}
        </Button>
      </div>
    </div>
  );
}
