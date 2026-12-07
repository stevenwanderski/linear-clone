"use client";

import { useOptimistic, useSyncExternalStore, useTransition } from "react";
import { toast } from "sonner";
import { setInvoiceStatusAction } from "@/actions/billing";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type InvoiceStatus = "draft" | "sent" | "paid";

const labels: Record<InvoiceStatus, string> = { draft: "Draft", sent: "Sent", paid: "Paid" };
const colors: Record<InvoiceStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  sent: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  paid: "bg-green-500/15 text-green-700 dark:text-green-300",
};
const items = (Object.keys(labels) as InvoiceStatus[]).map((value) => ({ value, label: labels[value] }));

export function StatusBadge({ status }: { status: InvoiceStatus }) {
  return <span className={cn("inline-flex rounded-md px-1.5 py-0.5 text-xs font-medium", colors[status])}>{labels[status]}</span>;
}

// Draft, sent or paid, set by hand. Shows the new status at once; the save happens behind it.
export function StatusSelect({ invoiceId, status }: { invoiceId: string; status: InvoiceStatus }) {
  const [shown, setShown] = useOptimistic(status);
  const [, startTransition] = useTransition();

  function change(next: InvoiceStatus | null) {
    if (!next || next === shown) return;
    startTransition(async () => {
      setShown(next);
      try {
        const { error } = await setInvoiceStatusAction(invoiceId, next);
        if (error) toast.error(error);
      } catch {
        toast.error("Couldn't change the status. Try again.");
      }
    });
  }

  return (
    <Select items={items} value={shown} onValueChange={change}>
      <SelectTrigger aria-label="Status" size="sm" className="w-28">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((i) => (
          <SelectItem key={i.value} value={i.value}>
            <StatusBadge status={i.value} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const noSubscribe = () => () => {};
const viewedTime = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format;

// "Viewed Dec 7, 2026, 3:42 PM" once the client opened the link; "Not viewed" while a sent invoice waits.
// The time is formatted in the browser, so it's in your time zone (the server only knows UTC).
export function ViewedLabel({ status, viewedAt }: { status: InvoiceStatus; viewedAt: Date | null }) {
  const browser = useSyncExternalStore(noSubscribe, () => true, () => false);
  if (viewedAt)
    return (
      <span className="text-xs text-muted-foreground" title="When the client first opened the invoice link">
        Viewed{browser && ` ${viewedTime(viewedAt)}`}
      </span>
    );
  if (status === "sent") return <span className="text-xs text-muted-foreground">Not viewed</span>;
  return null;
}
