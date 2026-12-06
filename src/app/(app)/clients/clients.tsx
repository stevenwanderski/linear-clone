"use client";

import { useState, useTransition } from "react";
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

type ClientProject = { id: string; name: string; rateCents: number };
type Client = { id: string; name: string; projects: ClientProject[] };

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format;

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

export function Clients({ clients }: { clients: Client[] }) {
  const [pending, startTransition] = useTransition();

  function create(formData: FormData) {
    startTransition(async () => {
      await run(() => createClientAction({ name: String(formData.get("name")) }));
    });
  }

  return (
    <div className="grid gap-4">
      <form action={create} className="flex items-end gap-2">
        <div className="grid flex-1 gap-2">
          <Label htmlFor="client-name">New client</Label>
          <Input id="client-name" name="name" placeholder="Acme Inc." required maxLength={100} autoComplete="off" data-1p-ignore />
        </div>
        <Button type="submit" disabled={pending}>{pending ? "Adding…" : "Add client"}</Button>
      </form>

      {clients.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-[13px] text-muted-foreground">
          No clients yet. Add one above, then give it projects with hourly rates.
        </p>
      ) : (
        clients.map((client) => (
          <div key={client.id} className="rounded-lg border">
            <div className="flex items-center gap-2 border-b px-4 py-2">
              <h2 className="flex-1 truncate text-[13px] font-semibold">{client.name}</h2>
              <ProjectDialog clientId={client.id} />
              <ClientDialog client={client} />
            </div>
            {client.projects.length === 0 ? (
              <p className="px-4 py-3 text-[13px] text-muted-foreground">No projects yet.</p>
            ) : (
              <ul className="divide-y">
                {client.projects.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-4 py-2 text-[13px]">
                    <span className="flex-1 truncate">{p.name}</span>
                    <span className="text-muted-foreground tabular-nums">{money(p.rateCents / 100)}/h</span>
                    <ProjectDialog clientId={client.id} project={p} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))
      )}
    </div>
  );
}

// Rename or delete a client.
function ClientDialog({ client }: { client: Client }) {
  const [open, setOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [pending, startTransition] = useTransition();

  function save(formData: FormData) {
    startTransition(async () => {
      if (await run(() => updateClientAction(client.id, { name: String(formData.get("name")) }))) setOpen(false);
    });
  }
  function remove() {
    startTransition(async () => {
      if (await run(() => deleteClientAction(client.id))) setOpen(false);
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
      <DialogTrigger render={<Button variant="ghost" size="icon-xs" aria-label={`Edit ${client.name}`} />}>
        <PencilIcon />
      </DialogTrigger>
      <DialogContent>
        {confirmingDelete ? (
          <DeleteConfirm
            title="Delete this client?"
            pending={pending}
            onCancel={() => setConfirmingDelete(false)}
            onDelete={remove}
          >
            This permanently deletes <span className="font-medium">{client.name}</span> and{" "}
            <span className="font-medium">
              {client.projects.length === 1 ? "its 1 project" : `all ${client.projects.length} of its projects`}
            </span>
            . This can&apos;t be undone.
          </DeleteConfirm>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Edit client</DialogTitle>
            </DialogHeader>
            <form action={save} className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="edit-client-name">Name</Label>
                <Input id="edit-client-name" name="name" defaultValue={client.name} required maxLength={100} autoFocus autoComplete="off" data-1p-ignore />
              </div>
              <DialogFooter className="sm:justify-between">
                <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setConfirmingDelete(true)}>
                  Delete client
                </Button>
                <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// Adds a project to a client, or edits/deletes one when given `project`.
function ProjectDialog({ clientId, project }: { clientId: string; project?: ClientProject }) {
  const [open, setOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [pending, startTransition] = useTransition();

  function save(formData: FormData) {
    const fields = { name: String(formData.get("name")), rate: String(formData.get("rate")) };
    startTransition(async () => {
      const ok = await run(() =>
        project ? updateClientProjectAction(project.id, fields) : createClientProjectAction(clientId, fields),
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
        if (!next) setConfirmingDelete(false);
      }}
    >
      {project ? (
        <DialogTrigger render={<Button variant="ghost" size="icon-xs" aria-label={`Edit ${project.name}`} />}>
          <PencilIcon />
        </DialogTrigger>
      ) : (
        <DialogTrigger render={<Button variant="ghost" size="xs" />}>
          <PlusIcon /> Project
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
            <form action={save} className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="client-project-name">Name</Label>
                <Input id="client-project-name" name="name" defaultValue={project?.name} placeholder="Website redesign" required maxLength={100} autoFocus autoComplete="off" data-1p-ignore />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="client-project-rate">Hourly rate ($)</Label>
                <Input
                  id="client-project-rate"
                  name="rate"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  defaultValue={project ? (project.rateCents / 100).toFixed(2) : undefined}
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
