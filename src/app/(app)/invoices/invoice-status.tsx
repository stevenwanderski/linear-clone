"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { CircleCheckIcon } from "lucide-react";
import { toast } from "sonner";
import { setInvoiceStatusAction } from "@/actions/billing";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export type InvoiceStatus = "draft" | "sent" | "paid";

const labels: Record<InvoiceStatus, string> = { draft: "Draft", sent: "Sent", paid: "Paid" };
const colors: Record<InvoiceStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  sent: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  paid: "bg-green-500/15 text-green-700 dark:text-green-300",
};

export function StatusBadge({ status }: { status: InvoiceStatus }) {
  return <span className={cn("inline-flex rounded-md px-1.5 py-0.5 text-xs font-medium", colors[status])}>{labels[status]}</span>;
}

// Marks the invoice paid on the day you pick (today by default, in your time zone).
// `primary` makes it the page's main button: once an invoice is sent, getting paid is the next step.
export function MarkPaidDialog({ invoiceId, primary }: { invoiceId: string; primary: boolean }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState("");
  const [pending, startTransition] = useTransition();

  function save() {
    startTransition(async () => {
      try {
        const { error } = await setInvoiceStatusAction(invoiceId, "paid", date);
        if (error) return void toast.error(error);
        setOpen(false);
      } catch {
        toast.error("Couldn't mark it paid. Try again.");
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setDate(new Date().toLocaleDateString("en-CA")); // the browser's today, YYYY-MM-DD
      }}
    >
      <DialogTrigger render={<Button variant={primary ? "default" : "outline"} size="sm" />}>
        <CircleCheckIcon /> Mark as paid
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mark as paid</DialogTitle>
          <DialogDescription>The invoice&apos;s status becomes Paid, with the date you got the money.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <Label htmlFor="paid-date">Paid on</Label>
          <Input id="paid-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={save} disabled={pending || !date}>
            {pending ? "Saving…" : "Mark as paid"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const paidDay = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format;

// "Paid Dec 5, 2026". A plain date, so it's formatted as UTC to keep the day from shifting.
export function PaidLabel({ paidDate }: { paidDate: string | null }) {
  if (!paidDate) return null;
  return <span className="text-xs text-muted-foreground">Paid {paidDay(new Date(`${paidDate}T00:00:00Z`))}</span>;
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
