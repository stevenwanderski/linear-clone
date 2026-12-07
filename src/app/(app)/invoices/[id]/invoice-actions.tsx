"use client";

import { useState, useTransition } from "react";
import { ExternalLinkIcon, SendIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react";
import { toast } from "sonner";
import { deleteInvoiceAction, sendInvoiceAction } from "@/actions/billing";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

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

type SendProps = {
  id: string;
  to: { name: string; email: string };
  defaultSubject: string;
  defaultMessage: string;
  publicUrl: string;
};

// Emails the client a link to the invoice. Shows who gets it, lets you edit the subject and message,
// and previews the page they'll see. Sending marks a draft as sent.
export function SendInvoiceDialog({ id, to, defaultSubject, defaultMessage, publicUrl }: SendProps) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function send(formData: FormData) {
    const fields = { subject: String(formData.get("subject")), message: String(formData.get("message")) };
    startTransition(async () => {
      try {
        const { error, caughtBy } = await sendInvoiceAction(id, fields);
        if (error) return void toast.error(error);
        toast.success(caughtBy ? `Test send: it went to ${caughtBy}, not to ${to.email}` : `Sent to ${to.email}`);
        setOpen(false);
      } catch {
        toast.error("Couldn't send the invoice. Try again.");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" />}>
        <SendIcon /> Send to client
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Send to client</DialogTitle>
          <DialogDescription>They&apos;ll get a link to view, print or save the invoice. No sign-in needed.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault(); // keeps what you typed if sending fails
            send(new FormData(e.currentTarget));
          }}
          className="grid gap-4"
        >
          <div className="grid gap-2">
            <Label>To</Label>
            {to.email ? (
              <p className="text-[13px]">
                {to.name} <span className="text-muted-foreground">&lt;{to.email}&gt;</span>
              </p>
            ) : (
              <p className="text-[13px] text-destructive">This invoice has no client email.</p>
            )}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="send-subject">Subject</Label>
            <Input id="send-subject" name="subject" defaultValue={defaultSubject} required maxLength={200} autoComplete="off" data-1p-ignore />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="send-message">Message</Label>
            <Textarea id="send-message" name="message" defaultValue={defaultMessage} maxLength={5000} className="min-h-40" />
            <p className="text-xs text-muted-foreground">A link to the invoice is added below your message.</p>
          </div>
          <DialogFooter className="sm:justify-between">
            <Button variant="ghost" nativeButton={false} render={<a href={publicUrl} target="_blank" rel="noreferrer" />}>
              <ExternalLinkIcon /> Preview
            </Button>
            <Button type="submit" disabled={pending || !to.email}>
              {pending ? "Sending…" : "Send"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
