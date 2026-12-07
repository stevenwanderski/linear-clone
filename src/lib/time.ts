// Pure helpers shared by the week grid (browser) and billing.ts (server). Dates are "YYYY-MM-DD" strings.

// "6:00", "1:30", "6", "1.5", "" -> minutes (0 for blank). Returns null if it can't be read.
export function parseDuration(text: string): number | null {
  const s = text.trim();
  if (s === "") return 0;
  const hm = /^(\d{1,2}):([0-5]\d)$/.exec(s);
  if (hm) return Number(hm[1]) * 60 + Number(hm[2]);
  if (/^\d{1,2}(\.\d+)?$/.test(s)) return Math.round(Number(s) * 60);
  return null;
}

// 90 -> "1:30"
export function formatDuration(minutes: number) {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

export function addDays(day: string, n: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// The Sunday on or before `day`. Weeks run Sunday to Saturday, like FreshBooks.
export function weekStart(day: string) {
  return addDays(day, -new Date(`${day}T00:00:00Z`).getUTCDay());
}

// A real calendar day: round-tripping catches "2026-02-30", which Date would roll into March.
export const isDay = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && addDays(s, 0) === s;

// 124 -> "0000124", like FreshBooks.
export const formatInvoiceNumber = (n: number) => String(n).padStart(7, "0");
