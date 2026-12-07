"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { saveTimeAction } from "@/actions/billing";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { addDays, formatDuration, parseDuration } from "@/lib/time";
import { cn } from "@/lib/utils";

type Project = { id: string; clientName: string; name: string };
type Entry = { clientProjectId: string; date: string; minutes: number; invoiced: boolean };

const cellKey = (projectId: string, day: string) => `${projectId}|${day}`;
const dayName = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format;
const monthDay = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format;
const utc = (day: string) => new Date(`${day}T00:00:00Z`);
// Blank or unreadable cells count as 0 in totals; Save is what complains about unreadable ones.
const minutesOf = (text: string | undefined) => parseDuration(text ?? "") ?? 0;

// FreshBooks-style week: one row per client project, one cell per day, typed as "6:00", "1:30", "6" or "1.5".
// Nothing is saved until you press Save, which sends only the cells you changed.
export function WeekGrid({ weekStart, projects, entries }: { weekStart: string; projects: Project[]; entries: Entry[] }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const saved = new Map(entries.map((e) => [cellKey(e.clientProjectId, e.date), e.minutes]));
  const invoiced = new Set(entries.filter((e) => e.invoiced).map((e) => cellKey(e.clientProjectId, e.date)));

  // Rows start as the projects with time this week; "New row" adds more.
  const [rowIds, setRowIds] = useState(() => projects.filter((p) => entries.some((e) => e.clientProjectId === p.id)).map((p) => p.id));
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(entries.map((e) => [cellKey(e.clientProjectId, e.date), formatDuration(e.minutes)])),
  );
  const [pending, startTransition] = useTransition();

  const rows = rowIds.map((id) => projects.find((p) => p.id === id)!).filter(Boolean);
  const unused = projects.filter((p) => !rowIds.includes(p.id));
  const changed = rows.flatMap((p) =>
    days
      .map((day) => ({ key: cellKey(p.id, day), clientProjectId: p.id, date: day }))
      .filter(({ key }) => key in values && parseDuration(values[key]) !== (saved.get(key) ?? 0)),
  );

  function save() {
    const unreadable = changed.find(({ key }) => parseDuration(values[key]) === null);
    if (unreadable) return void toast.error(`Can't read "${values[unreadable.key]}". Use 6:00, 1:30, 6 or 1.5.`);
    startTransition(async () => {
      try {
        const { error } = await saveTimeAction(
          changed.map(({ key, clientProjectId, date }) => ({ clientProjectId, date, minutes: parseDuration(values[key])! })),
        );
        if (error) toast.error(error);
        else toast.success("Time saved");
      } catch {
        toast.error("Couldn't save your time. Try again.");
      }
    });
  }

  if (projects.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-6 text-center text-[13px] text-muted-foreground">
        No client projects yet.{" "}
        <Link href="/clients" className="underline underline-offset-2">
          Add a client and a project
        </Link>{" "}
        first, then log time against it here.
      </p>
    );
  }

  const total = (cells: string[]) => formatDuration(cells.reduce((sum, key) => sum + minutesOf(values[key]), 0));

  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-1 text-[13px] font-medium">
        <Button variant="ghost" size="icon-xs" aria-label="Previous week" nativeButton={false} render={<Link href={`/time?week=${addDays(weekStart, -7)}`} />}>
          <ChevronLeftIcon />
        </Button>
        <Button variant="ghost" size="icon-xs" aria-label="Next week" nativeButton={false} render={<Link href={`/time?week=${addDays(weekStart, 7)}`} />}>
          <ChevronRightIcon />
        </Button>
        <span className="ml-1">
          {monthDay(utc(days[0]))} – {monthDay(utc(days[6]))}, {utc(days[6]).getUTCFullYear()}
        </span>
      </div>

      <div className="overflow-x-auto rounded-lg border">
        {/* Fixed layout: columns keep their widths whatever you type, so the grid never shifts. */}
        <table className="w-full min-w-[760px] table-fixed text-[13px]">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Project</th>
              {days.map((day) => (
                <th key={day} className="w-20 px-1 py-2 font-medium">
                  <div>{dayName(utc(day))}</div>
                  <div className="font-normal">{utc(day).getUTCDate()}</div>
                </th>
              ))}
              <th className="w-24 px-4 py-2 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-6 text-center text-muted-foreground">
                  No time this week. Add a row to start.
                </td>
              </tr>
            )}
            {rows.map((p) => (
              <tr key={p.id}>
                <td className="max-w-56 px-4 py-2">
                  <div className="truncate font-medium">{p.name}</div>
                  <div className="truncate text-xs text-muted-foreground">{p.clientName}</div>
                </td>
                {days.map((day) => {
                  const key = cellKey(p.id, day);
                  const locked = invoiced.has(key); // on an invoice: read-only until that invoice is deleted
                  return (
                    <td key={day} className="px-1 py-2">
                      <Input
                        aria-label={`${p.name}, ${dayName(utc(day))} ${monthDay(utc(day))}${locked ? ", invoiced" : ""}`}
                        readOnly={locked}
                        title={locked ? "On an invoice" : undefined}
                        value={values[key] ?? ""}
                        onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
                        // Tidy "1.5" into "1:30" once you leave the cell; leave unreadable text for Save to flag.
                        onBlur={() => {
                          const m = parseDuration(values[key] ?? "");
                          if (m !== null) setValues((v) => ({ ...v, [key]: m === 0 ? "" : formatDuration(m) }));
                        }}
                        inputMode="decimal"
                        autoComplete="off"
                        className={cn(
                          "h-8 text-center tabular-nums",
                          parseDuration(values[key] ?? "") === null && "border-destructive",
                          locked && "cursor-default border-transparent bg-muted text-muted-foreground focus-visible:ring-0",
                        )}
                      />
                    </td>
                  );
                })}
                <td className="px-4 py-2 text-right font-medium tabular-nums">{total(days.map((d) => cellKey(p.id, d)))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t bg-muted/50 font-medium tabular-nums">
            <tr>
              <td className="px-4 py-2">
                {unused.length > 0 && (
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button variant="ghost" size="xs" />}>
                      <PlusIcon /> New row
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-64">
                      {unused.map((p) => (
                        <DropdownMenuItem key={p.id} onClick={() => setRowIds((ids) => [...ids, p.id])}>
                          <span className="truncate">
                            {p.name} <span className="text-muted-foreground">({p.clientName})</span>
                          </span>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </td>
              {days.map((day) => (
                <td key={day} className="px-1 py-2 text-center tabular-nums">
                  {total(rows.map((p) => cellKey(p.id, day)))}
                </td>
              ))}
              <td className="px-4 py-2 text-right tabular-nums">{total(rows.flatMap((p) => days.map((d) => cellKey(p.id, d))))}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="flex justify-end">
        <Button onClick={save} disabled={pending || changed.length === 0}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
    </div>
  );
}
