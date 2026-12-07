"use client";

import { useMemo, useState, useTransition } from "react";
import { LinkIcon, SendIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react";
import { toast } from "sonner";
import { deleteInvoiceAction, sendInvoiceAction } from "@/actions/billing";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { invoiceEmailHtml, type InvoiceEmailInput } from "@/lib/invoice-email";

// Copies the invoice's public link, to share it some other way than the Send email.
export function CopyLinkButton({ url }: { url: string }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied");
    } catch {
      toast.error("Couldn't copy the link");
    }
  }
  return (
    <Button variant="outline" size="sm" onClick={copy}>
      <LinkIcon /> Copy link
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

type SendProps = {
  id: string;
  from: { name: string; email: string };
  to: { name: string; email: string };
  replyTo: string;
  defaultSubject: string;
  defaultMessage: string;
  email: Omit<InvoiceEmailInput, "message">;
};

// Emails the client a link to the invoice. Shows the whole email as they'll get it, updating as you type.
// Sending marks a draft as sent.
export function SendInvoiceDialog({ id, from, to, replyTo, defaultSubject, defaultMessage, email }: SendProps) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [subject, setSubject] = useState(defaultSubject);
  const [message, setMessage] = useState(defaultMessage);
  const html = useMemo(() => invoiceEmailHtml({ ...email, message }), [email, message]);

  function send() {
    startTransition(async () => {
      try {
        const { error, caughtBy } = await sendInvoiceAction(id, { subject, message });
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
      <DialogContent className="sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Send to client</DialogTitle>
          <DialogDescription>They&apos;ll get this email with a link to view, print or save the invoice. No sign-in needed.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="grid gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
        >
          <div className="grid content-start gap-4">
            <div className="grid gap-2">
              <Label htmlFor="send-subject">Subject</Label>
              <Input id="send-subject" value={subject} onChange={(e) => setSubject(e.target.value)} required maxLength={200} autoComplete="off" data-1p-ignore />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="send-message">Message</Label>
              <Textarea id="send-message" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={5000} className="min-h-48" />
              <p className="text-xs text-muted-foreground">The amount, due date and a View invoice button are added below your message.</p>
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-b bg-muted/50 px-4 py-3 text-[13px]">
              <dt className="text-muted-foreground">From</dt>
              <dd className="truncate">
                {from.name} <span className="text-muted-foreground">&lt;{from.email}&gt;</span>
              </dd>
              <dt className="text-muted-foreground">To</dt>
              <dd className="truncate">
                {to.email ? (
                  <>
                    {to.name} <span className="text-muted-foreground">&lt;{to.email}&gt;</span>
                  </>
                ) : (
                  <span className="text-destructive">This invoice has no client email.</span>
                )}
              </dd>
              <dt className="text-muted-foreground">Reply-To</dt>
              <dd className="truncate text-muted-foreground">{replyTo}</dd>
              <dt className="text-muted-foreground">Subject</dt>
              <dd className="truncate font-medium">{subject}</dd>
            </dl>
            {/* sandbox: the preview can't run scripts; links in it open in a new tab. */}
            <iframe title="Email preview" srcDoc={html.replace("<head>", '<head><base target="_blank">')} sandbox="allow-popups allow-popups-to-escape-sandbox" className="h-[420px] w-full bg-[#f4f4f5]" />
          </div>

          <DialogFooter className="md:col-span-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !to.email || !subject.trim()}>
              {pending ? "Sending…" : "Send"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
