# Linear Lite

A personal tool (not for sale) with two halves: a small Linear clone (projects + issues, keyboard-driven UI, MCP server so Claude can manage issues) and a FreshBooks-style **Billing** section (time tracking + invoicing). Next.js 16 (`cacheComponents`), Postgres on Coolify, Drizzle, Better Auth (GitHub), Base UI, Tailwind, Vitest.

Repo: https://github.com/stevenwanderski/linear-clone (public, branch `main`). Never commit secrets or `.env*` files.
Live site: https://linear.bxcreative.com (Coolify auto-deploys every push to `main`).

The full plan is in `BUILD_PLAN.md`. Read it when a card needs more detail.

@AGENTS.md

## How we work

The work is split into Linear cards (team "Happy Code", project "Linear", titled `01 · …` to `21 · …`). Linear is the source of truth for progress.

- **"next card"** means the lowest-numbered card in Todo. Read it with the Linear MCP before starting.
- Move the card to In Progress when you start.
- I'm learning: work in small steps, explain what each step does and why, and stop for my review before moving on.
- Don't commit until I've reviewed. Never add Claude attribution to commits.
- When I say the card is done, move it to Done. If we made a decision the code doesn't show, add one line to **Decisions** below.

## What's built

**Tasks (the Linear clone).** Sidebar heading "Tasks" lists projects; `/p/[key]` board/list, `/p/[key]/[number]` issue page. MCP at `/api/mcp` (API keys from Settings): list/get/create/update/delete issues, list/create projects. Docs at `/docs`, landing at `/welcome`.

**Billing** (sidebar group: Time, Invoices, Clients, Projects). Everything is per signed-in user, USD only, money stored as integer cents.
- **Clients** `/clients`, `/clients/[id]`: name, contact, email, address, optional default hourly rate (`rateCents`). A client with invoices can't be deleted.
- **Projects** `/projects` (table `client_projects`, not the Linear `projects`): each belongs to a client, has a required hourly rate that defaults to the client's rate. Created/edited via `ProjectDialog` in `clients/client-dialogs.tsx` (pass `clients` to show a client picker, or `clientId`).
- **Time** `/time`: week grid, one `time_entries` row per project per day (minutes). Time on an invoice is locked (`invoiceId` set); deleting the invoice frees it.
- **Invoices** `/invoices`, `/invoices/new`, `/invoices/[id]`: built from a client + date range (presets This month / Last month). An invoice is a **snapshot** (names, addresses, rates copied in). Numbers come from `billing_settings.nextInvoiceNumber`, shown 7-digit padded (`0000124`). Status draft → sent → paid. Due date = issue date + `termsDays`.
- **Settings** `/settings`: business name/address (put the person's name on the address's first line), terms, default notes, API keys.
- **Public invoice link** `/i/<token>`: 64-hex `publicToken` (DB default), no sign-in (allowed in `src/proxy.ts`), noindex + no-referrer, always light theme (`.light` class; see the `dark` variant in `globals.css`). Opening it as anyone but the owner sets `viewedAt` once ("Viewed <time>" / "Not viewed"). Chosen over an email pixel because Apple Mail prefetches images.
- **Send to client**: dialog with editable subject/message and a full HTML preview (iframe of `invoiceEmailHtml` from `src/lib/invoice-email.ts`, the same function the server sends). Sending marks a draft "sent". Copy link button sits next to it.
- **Email** `src/lib/email.ts`: nodemailer over SMTP, env `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, optional `EMAIL_FROM`. Currently Mailtrap sandbox (toast says it went to the test inbox). No `SMTP_HOST`: dev logs to the terminal, production errors. Creds live only in `.env.local` and Coolify env.
- Shared: `InvoiceDocument` (layout used by the app and public page), `PrintButton` (print / save as PDF).

## Gotchas

- The dev server on :3001 sometimes serves stale CSS or stale server actions. Make a real edit or restart it; to rule it out, `npm run build && npx next start -p 3005` (the login cookie works across localhost ports).
- Times shown in the browser's zone use `useSyncExternalStore` to avoid hydration mismatches.
- Base UI: use the `render` prop (not `asChild`); selects use `alignItemWithTrigger={false}` to act like a normal dropdown.
- Don't read the clipboard from page JS while testing (permission prompt freezes the tab); use `pbpaste`.

## Rules

- `src/lib/issues.ts` (projects, issues) and `src/lib/billing.ts` (clients, time, invoices) are the only code that touches the database. Server actions and MCP tools both call them.
- Middleware only checks the session cookie. No DB calls there.
- Keep it simple. No features beyond the current card.

## Decisions

<!-- One line each: what we chose and why. -->
- Node 22 (`.nvmrc`), because the Better Auth CLI needs it.
- Dev server runs on port 3001 (`npm run dev`), because another project always uses 3000.
- Vitest tests never touch the live database. Tests that need one swap `@/db` for an in-memory PGlite built from the real migrations (see `src/lib/authorization.test.ts`).
- Local dev (`.env.local`) uses its own database: `linear_development` in Postgres.app (v17, port 5432). Nothing created locally shows on the live site.
- Leaving Neon: production moves to a Postgres on the Coolify server and starts empty (no data copied from Neon).
- Claude Code's `linear-lite` MCP server is added at local scope (`claude mcp add -s local`), so the API key stays out of the repo.
- Open sign-up (no email allowlist): anyone with GitHub can sign in, and projects are scoped to their owner.
- No OAuth / claude.ai connectors (card 20 canceled): MCP auth is API keys only.
- All work happens directly on `main` (no feature branches). Every push deploys, so run `npm run build` and `npm test` first.
- Billing work isn't tracked as Linear cards; it's done from direct requests.
- Migrations run automatically on deploy: `npm start` is `drizzle-kit migrate && next start`. Not Coolify's pre-deployment command, which runs in the old container. The old container keeps serving while the new one migrates, so dropping a column takes two deploys: first stop using it, then drop it. `drizzle-kit` must stay installed in the image (don't set `RAILPACK_PRUNE_DEPS`).
