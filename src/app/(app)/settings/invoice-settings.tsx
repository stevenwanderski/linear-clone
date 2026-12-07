"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { saveBillingSettingsAction } from "@/actions/billing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Settings = { businessName: string; businessAddress: string; nextInvoiceNumber: number; termsDays: number; notes: string };

export function InvoiceSettings({ settings }: { settings: Settings }) {
  const [pending, startTransition] = useTransition();

  function save(formData: FormData) {
    const field = (name: string) => String(formData.get(name));
    startTransition(async () => {
      try {
        const { error } = await saveBillingSettingsAction({
          businessName: field("businessName"),
          businessAddress: field("businessAddress"),
          nextInvoiceNumber: field("nextInvoiceNumber"),
          termsDays: field("termsDays"),
          notes: field("notes"),
        });
        if (error) toast.error(error);
        else toast.success("Invoice settings saved");
      } catch {
        toast.error("Couldn't save your settings. Try again.");
      }
    });
  }

  return (
    // onSubmit preventDefault keeps what you typed if the server rejects it; a plain form action would reset the fields.
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(new FormData(e.currentTarget));
      }}
      className="grid gap-4 rounded-lg border p-4"
    >
      <div className="grid gap-2">
        <Label htmlFor="business-name">Business name</Label>
        <Input id="business-name" name="businessName" defaultValue={settings.businessName} placeholder="Happy Code LLC" maxLength={100} autoComplete="organization" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="business-address">Business address</Label>
        <Textarea id="business-address" name="businessAddress" defaultValue={settings.businessAddress} maxLength={500} placeholder={"123 Main St\nSpringfield, IL 62701"} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="grid gap-2">
          <Label htmlFor="next-invoice-number">Next invoice number</Label>
          <Input id="next-invoice-number" name="nextInvoiceNumber" type="number" min={1} max={9999999} step={1} defaultValue={settings.nextInvoiceNumber} required />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="terms-days">Payment terms (days)</Label>
          <Input id="terms-days" name="termsDays" type="number" min={0} max={365} step={1} defaultValue={settings.termsDays} required />
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="invoice-notes">Default notes</Label>
        <Textarea id="invoice-notes" name="notes" defaultValue={settings.notes} maxLength={2000} placeholder="Payment instructions, thank-you note…" />
        <p className="text-xs text-muted-foreground">Added to each new invoice. You can change them per invoice.</p>
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
      </div>
    </form>
  );
}
