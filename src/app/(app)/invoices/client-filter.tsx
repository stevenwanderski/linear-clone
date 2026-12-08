"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const ALL = "all";

// Picks which client's invoices the list shows. The choice lives in the URL (?client=<id>), next to the sort.
export function ClientFilter({ clients, value }: { clients: { value: string; label: string }[]; value: string | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function pick(client: string | null) {
    const params = new URLSearchParams(searchParams);
    if (client && client !== ALL) params.set("client", client);
    else params.delete("client");
    router.replace(`${pathname}?${params}`, { scroll: false });
  }

  return (
    <Select items={[{ value: ALL, label: "All clients" }, ...clients]} value={value ?? ALL} onValueChange={pick}>
      <SelectTrigger aria-label="Client" className="w-56">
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
  );
}
