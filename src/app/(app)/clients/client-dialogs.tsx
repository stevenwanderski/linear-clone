"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PencilIcon, PlusIcon, TriangleAlertIcon } from "lucide-react";
import { toast } from "sonner";
import {
  createClientAction,
  createClientProjectAction,
  deleteClientAction,
  deleteClientProjectAction,
  updateClientAction,
  updateClientProjectAction,
} from "@/actions/billing";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type ClientProject = { id: string; name: string; rateCents: number };

// Runs a server action, shows its error as a toast, and returns whether it worked.
async function run(action: () => Promise<{ error?: string }>) {
  try {
    const { error } = await action();
    if (error) toast.error(error);
    return !error;
  } catch {
    toast.error("Something went wrong. Try again.");
    return false;
  }
}

// Adds a client (no `client`) and opens its page, or edits/deletes one. Deleting goes back to the list.
type ClientFields = { name: string; contactName: string; email: string; address: string };
const dollars = (cents: number | null | undefined) => (cents == null ? undefined : (cents / 100).toFixed(2));

export function ClientDialog({ client }: { client?: ClientFields & { id: string; rateCents: number | null; projectCount: number } }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [pending, startTransition] = useTransition();

  function save(formData: FormData) {
    const field = (name: keyof ClientFields | "rate") => String(formData.get(name));
    const fields = { name: field("name"), contactName: field("contactName"), email: field("email"), address: field("address"), rate: field("rate") };
    startTransition(async () => {
      if (client) {
        if (await run(() => updateClientAction(client.id, fields))) setOpen(false);
      } else {
        try {
          const { id, error } = await createClientAction(fields);
          if (error) return void toast.error(error);
          setOpen(false); // Next keeps the list page alive in the background; don't leave its dialog open
          router.push(`/clients/${id}`);
        } catch {
          toast.error("Something went wrong. Try again.");
        }
      }
    });
  }
  // On success the action redirects to the list. No try/catch: Next.js signals that redirect by throwing.
  function remove() {
    if (!client) return;
    startTransition(async () => {
      const { error } = await deleteClientAction(client.id);
      if (error) toast.error(error);
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setConfirmingDelete(false);
      }}
    >
      {client ? (
        <DialogTrigger render={<Button variant="outline" size="sm" />}>
          <PencilIcon /> Edit client
        </DialogTrigger>
      ) : (
        <DialogTrigger render={<Button size="sm" />}>
          <PlusIcon /> New client
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-lg">
        {client && confirmingDelete ? (
          <DeleteConfirm
            title="Delete this client?"
            pending={pending}
            onCancel={() => setConfirmingDelete(false)}
            onDelete={remove}
          >
            This permanently deletes <span className="font-medium">{client.name}</span> and{" "}
            <span className="font-medium">
              {client.projectCount === 1 ? "its 1 project" : `all ${client.projectCount} of its projects`}
            </span>
            , including their logged time. This can&apos;t be undone.
          </DeleteConfirm>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{client ? "Edit client" : "New client"}</DialogTitle>
            </DialogHeader>
            <form
              onSubmit={(e) => {
                e.preventDefault(); // keeps what you typed if the server rejects it; a form action would reset the fields
                save(new FormData(e.currentTarget));
              }}
              className="grid gap-4"
            >
              <div className="grid gap-2">
                <Label htmlFor="client-name">Client name</Label>
                <Input id="client-name" name="name" defaultValue={client?.name} placeholder="Acme Inc." required maxLength={100} autoFocus autoComplete="off" data-1p-ignore />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="client-contact-name">Contact name</Label>
                  <Input id="client-contact-name" name="contactName" defaultValue={client?.contactName} placeholder="Pat Lee" required maxLength={100} autoComplete="off" data-1p-ignore />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="client-email">Email</Label>
                  <Input id="client-email" name="email" type="email" defaultValue={client?.email} placeholder="pat@acme.com" required maxLength={254} autoComplete="off" data-1p-ignore />
                </div>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="client-rate">Hourly rate ($)</Label>
                <Input id="client-rate" name="rate" type="number" min="0" step="0.01" inputMode="decimal" defaultValue={dollars(client?.rateCents)} placeholder="150.00" className="w-40" />
                <p className="text-xs text-muted-foreground">Optional. New projects for this client start with this rate.</p>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="client-address">Address</Label>
                <Textarea id="client-address" name="address" defaultValue={client?.address} maxLength={500} data-1p-ignore placeholder={"123 Main St\nSpringfield, IL 62701"} />
              </div>
              <DialogFooter className={client ? "sm:justify-between" : undefined}>
                {client && (
                  <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setConfirmingDelete(true)}>
                    Delete client
                  </Button>
                )}
                <Button type="submit" disabled={pending}>{pending ? "Saving…" : client ? "Save" : "Add client"}</Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

type ClientOption = { id: string; name: string; rateCents: number | null };

// Adds a project to a client (its rate starts at the client's rate), or edits/deletes one when given `project`.
// Pass `clients` instead of `clientId` to pick the client in the dialog (the Projects page).
export function ProjectDialog({
  clientId,
  clientRateCents,
  clients,
  project,
}: {
  clientId?: string;
  clientRateCents?: number | null;
  clients?: ClientOption[];
  project?: ClientProject;
}) {
  const [open, setOpen] = useState(false);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = clients?.find((c) => c.id === pickedId);
  const targetClientId = clientId ?? picked?.id;
  const defaultRate = picked ? picked.rateCents : clientRateCents;
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [pending, startTransition] = useTransition();

  function save(formData: FormData) {
    const fields = { name: String(formData.get("name")), rate: String(formData.get("rate")) };
    if (!project && !targetClientId) return void toast.error("Pick a client");
    startTransition(async () => {
      const ok = await run(() =>
        project ? updateClientProjectAction(project.id, fields) : createClientProjectAction(targetClientId!, fields),
      );
      if (ok) setOpen(false);
    });
  }
  function remove() {
    startTransition(async () => {
      if (project && (await run(() => deleteClientProjectAction(project.id)))) setOpen(false);
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setConfirmingDelete(false);
          setPickedId(null);
        }
      }}
    >
      {project ? (
        <DialogTrigger render={<Button variant="ghost" size="icon-xs" aria-label={`Edit ${project.name}`} />}>
          <PencilIcon />
        </DialogTrigger>
      ) : (
        <DialogTrigger render={<Button variant="outline" size="sm" />}>
          <PlusIcon /> New project
        </DialogTrigger>
      )}
      <DialogContent>
        {project && confirmingDelete ? (
          <DeleteConfirm
            title="Delete this project?"
            pending={pending}
            onCancel={() => setConfirmingDelete(false)}
            onDelete={remove}
          >
            This permanently deletes <span className="font-medium">{project.name}</span>. This can&apos;t be undone.
          </DeleteConfirm>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{project ? "Edit project" : "New project"}</DialogTitle>
            </DialogHeader>
            <form
              onSubmit={(e) => {
                e.preventDefault(); // keeps what you typed if the server rejects it; a form action would reset the fields
                save(new FormData(e.currentTarget));
              }}
              className="grid gap-4"
            >
              {clients && !project && (
                <div className="grid gap-2">
                  <Label>Client</Label>
                  <Select name="clientId" required items={clients.map((c) => ({ value: c.id, label: c.name }))} value={pickedId} onValueChange={setPickedId}>
                    <SelectTrigger aria-label="Client" className="w-full">
                      <SelectValue placeholder="Pick a client" />
                    </SelectTrigger>
                    <SelectContent alignItemWithTrigger={false}>
                      {clients.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="grid gap-2">
                <Label htmlFor="client-project-name">Name</Label>
                <Input id="client-project-name" name="name" defaultValue={project?.name} placeholder="Website redesign" required maxLength={100} autoFocus autoComplete="off" data-1p-ignore />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="client-project-rate">Hourly rate ($)</Label>
                <Input
                  key={pickedId} // picking a client resets the rate to that client's rate
                  id="client-project-rate"
                  name="rate"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  defaultValue={dollars(project ? project.rateCents : defaultRate)}
                  placeholder="150.00"
                  required
                />
              </div>
              <DialogFooter className={project ? "sm:justify-between" : undefined}>
                {project && (
                  <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setConfirmingDelete(true)}>
                    Delete project
                  </Button>
                )}
                <Button type="submit" disabled={pending}>{pending ? "Saving…" : project ? "Save" : "Add project"}</Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// The warning that replaces a dialog's form, so deleting always takes a second, deliberate click.
function DeleteConfirm({
  title,
  pending,
  onCancel,
  onDelete,
  children,
}: {
  title: string;
  pending: boolean;
  onCancel: () => void;
  onDelete: () => void;
  children: React.ReactNode;
}) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription className="sr-only">This permanently deletes it.</DialogDescription>
      </DialogHeader>
      <div role="alert" className="flex gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
        <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
        <p>{children}</p>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <Button variant="destructive" onClick={onDelete} disabled={pending}>
          {pending ? "Deleting…" : "Delete"}
        </Button>
      </DialogFooter>
    </>
  );
}
