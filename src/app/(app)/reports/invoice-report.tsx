"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { reportInvoicesAction } from "@/actions/billing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { addDays, formatInvoiceNumber } from "@/lib/time";
import { StatusBadge, type InvoiceStatus } from "../invoices/invoice-status";

type Props = { clients: { value: string; label: string }[] };
type Invoice = Awaited<ReturnType<typeof reportInvoicesAction>>[number];

const money = (cents: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
const shortDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format;
const day = (d: string) => shortDate(new Date(`${d}T00:00:00Z`));
// The browser's own date ("en-CA" formats as YYYY-MM-DD), as on the New invoice form.
const localToday = () => new Date().toLocaleDateString("en-CA");
const noSubscribe = () => () => {};
const ALL = "all"; // the pickers' "All …" value
const statuses = [
  { value: ALL, label: "All statuses" },
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Sent" },
  { value: "paid", label: "Paid" },
];

// Waits for the browser's date so "This month" means your month, not the server's.
export function InvoiceReport(props: Props) {
  const today = useSyncExternalStore(noSubscribe, localToday, () => null);
  return today ? <Report {...props} today={today} /> : <Skeleton className="h-64 w-full" />;
}

function Report({ clients, today }: Props & { today: string }) {
  const year = Number(today.slice(0, 4));
  // Day 28 + 4 always lands in next month; its 1st minus a day is this month's last day.
  const thisMonth = { start: `${today.slice(0, 7)}-01`, end: addDays(`${addDays(`${today.slice(0, 7)}-28`, 4).slice(0, 7)}-01`, -1) };
  const presets = [
    { label: "This month", ...thisMonth },
    { label: "This year", start: `${year}-01-01`, end: `${year}-12-31` },
    { label: "Last year", start: `${year - 1}-01-01`, end: `${year - 1}-12-31` },
  ];
  const [start, setStart] = useState(thisMonth.start);
  const [end, setEnd] = useState(thisMonth.end);
  const [clientId, setClientId] = useState(ALL);
  const [status, setStatus] = useState<InvoiceStatus | typeof ALL>(ALL);
  const [loaded, setLoaded] = useState<Invoice[] | null>(null); // null = loading
  // Status is filtered here: the list is already loaded, so switching it needs no trip to the server.
  const invoices = loaded && (status === ALL ? loaded : loaded.filter((i) => i.status === status));

  // Reloads whenever a filter changes. `stale` drops answers that arrive out of order.
  useEffect(() => {
    if (!start || !end) return;
    let stale = false;
    reportInvoicesAction(start, end, clientId === ALL ? null : clientId)
      .then((next) => !stale && setLoaded(next))
      .catch(() => !stale && toast.error("Couldn't load the report. Try again."));
    return () => {
      stale = true;
      setLoaded(null);
    };
  }, [start, end, clientId]);

  const sum = (list: Invoice[]) => list.reduce((s, i) => s + i.totalCents, 0);
  const totals = invoices && [
    { label: "Invoiced", cents: sum(invoices) },
    { label: "Paid", cents: sum(invoices.filter((i) => i.status === "paid")) },
    { label: "Outstanding", cents: sum(invoices.filter((i) => i.status !== "paid")) },
  ];

  return (
    <div className="grid gap-6">
      <div className="grid gap-4 rounded-lg border p-4">
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Issued</span>
          {presets.map((p) => (
            <Button
              key={p.label}
              type="button"
              size="xs"
              variant={start === p.start && end === p.end ? "secondary" : "ghost"}
              onClick={() => {
                setStart(p.start);
                setEnd(p.end);
              }}
            >
              {p.label}
            </Button>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-4">
          <div className="grid gap-2">
            <Label htmlFor="report-start">From</Label>
            <Input id="report-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="report-end">To</Label>
            <Input id="report-end" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label>Client</Label>
            <Select items={[{ value: ALL, label: "All clients" }, ...clients]} value={clientId} onValueChange={(v) => setClientId(v ?? ALL)}>
              <SelectTrigger aria-label="Client" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                <SelectItem value={ALL}>All clients</SelectItem>
                {clients.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label>Status</Label>
            <Select items={statuses} value={status} onValueChange={(v) => setStatus((v ?? ALL) as InvoiceStatus | typeof ALL)}>
              <SelectTrigger aria-label="Status" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                {statuses.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        {(totals ?? [{ label: "Invoiced" }, { label: "Paid" }, { label: "Outstanding" }]).map((t) => (
          <div key={t.label} className="rounded-lg border p-4">
            <p className="text-xs text-muted-foreground">{t.label}</p>
            {"cents" in t ? (
              <p className="mt-1 text-lg font-semibold tabular-nums">{money(t.cents)}</p>
            ) : (
              <Skeleton className="mt-2 h-5 w-24" />
            )}
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-lg border">
        <table className="w-full text-[13px]">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Number</th>
              <th className="px-4 py-2 text-left font-medium">Client</th>
              <th className="px-4 py-2 text-left font-medium">Issued</th>
              <th className="px-4 py-2 text-left font-medium">Status</th>
              <th className="px-4 py-2 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {invoices === null ? (
              <tr>
                <td colSpan={5} className="px-4 py-3">
                  <Skeleton className="h-4 w-full" />
                </td>
              </tr>
            ) : invoices.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                  No matching invoices in this period.
                </td>
              </tr>
            ) : (
              invoices.map((i) => (
                <tr key={i.id} className="relative hover:bg-muted/50">
                  <td className="px-4 py-2.5 font-medium tabular-nums">
                    <Link href={`/invoices/${i.id}`} className="after:absolute after:inset-0">
                      {formatInvoiceNumber(i.number)}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5">{i.clientName}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">{day(i.issueDate)}</td>
                  <td className="px-4 py-2.5">
                    <StatusBadge status={i.status} />
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{money(i.totalCents)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
