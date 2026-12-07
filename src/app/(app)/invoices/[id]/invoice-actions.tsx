"use client";

import { useState, useTransition } from "react";
import { PrinterIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react";
import { toast } from "sonner";
import { deleteInvoiceAction } from "@/actions/billing";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

// The browser's print dialog; "Save as PDF" there makes the PDF. Print styles hide everything but the invoice.
export function PrintButton() {
  return (
    <Button variant="outline" size="sm" onClick={() => window.print()}>
      <PrinterIcon /> Print / PDF
    </Button>
  );
}

export function DeleteInvoiceDialog({ id, number }: { id: string; number: string }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  // On success the action redirects to the list. No try/catch: Next.js signals that redirect by throwing.
  function remove() {
    startTransition(async () => {
      const { error } = await deleteInvoiceAction(id);
      if (error) toast.error(error);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Delete invoice" />}>
        <Trash2Icon />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete invoice {number}?</DialogTitle>
          <DialogDescription className="sr-only">This permanently deletes the invoice.</DialogDescription>
        </DialogHeader>
        <div role="alert" className="flex gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
          <p>
            This permanently deletes the invoice. Its time goes back to unbilled, so you can edit it and invoice it again. The number{" "}
            {number} won&apos;t be reused. This can&apos;t be undone.
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={remove} disabled={pending}>
            {pending ? "Deleting…" : "Delete invoice"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
