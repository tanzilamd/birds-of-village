# Birds of Village: guide for coding agents

> মালিকের জন্য: এই ফাইল AI agent আর ডেভেলপারদের নিয়ম। আপনার পড়ার ম্যানুয়াল `docs/` ফোল্ডারে।

A Bengali-first online shop, bird-care knowledge hub and owner's dashboard for the YouTube channel
[@BirdsOfVillage](https://www.youtube.com/@BirdsOfVillage). The owner is not a programmer and runs everything
from `/admin`, mostly on an Android phone. Customers are in Bangladesh, mostly on phones and slow connections.

Not live yet at version 1.0.0: it has been built and tested locally, never deployed.

## Commands

```bash
npm ci                 # Node 22.22 or a later 22.x
cp .env.example .dev.vars
npm run dev            # http://localhost:5173, local D1 in .wrangler/state
npm run demo           # sample shop, LOCAL database only.  npm run demo:reset empties it
npm run check          # typecheck, unit and integration tests, production build. Run before every commit
npm run test:e2e       # real browser on the production build. CHROME_PATH=/path/to/chrome uses an installed one
npm run deploy:check   # deploy rehearsal, uploads nothing
```

Never run `npm run deploy`, `wrangler ... --remote`, or push to `main` unless the owner asked for exactly that.
A push to `main` goes live.

## How it is built

One Cloudflare Worker (`workers/app.ts`) serves pages, dashboard, pictures and an hourly job. React Router 8
framework mode with SSR, React 19, Tailwind 4, D1 with plain SQL, optional R2.

```text
app/core/              pure rules and helpers, shared by server and browser. No I/O
app/server/services/   every business rule and all SQL
app/routes/store/      customer pages       app/routes/admin/   dashboard pages
app/components/        ui.tsx, store/, admin/ (read parts.tsx first), art/
app/i18n/              bn.ts and en.ts: every word a customer sees
migrations/            numbered SQL, applied by the Worker itself on first request
```

- Routes read the form, call a service, return data. No SQL in routes, no business rules in components.
- Files named `*.server.ts` never reach the browser. Keep secrets, SQL and hashing there.
- `App` (`context.server.ts`) carries `env`, `db`, `now`, `origin`, `ip`, `later`. Use `app.now`, not `Date.now()`, so tests can move time.
- Dashboard actions answer with `done()`, `failed()`, `checkFields()` (`outcome.server.ts`) and the UI uses `ActionForm`.
  Failures must have status 400: any successful POST under `/admin` marks all stored shop pages as out of date.
- New dashboard pages go **inside** the `admin` block of `app/routes.ts` and start with `requireArea("...")`.
- Forms must work without JavaScript on the customer side.

More: [technical manual](docs/04-technical-manual.md), [recipes for common changes](docs/05-future-development-manual.md).

## Database

- Money is whole Taka in INTEGER. Times are epoch milliseconds in UTC, shown in Asia/Dhaka.
- `_bn` is required, `_en` optional and falls back to Bengali.
- Several writes that belong together go in one `db.batch([...])`, which is a transaction.
- Constraints carry the important rules (stock never negative, totals add up, one order per form, one order per transaction ID). Keep it that way: add a constraint, not only an `if`.
- **Never edit a migration that has been released. Add `migrations/000N_name.sql`.** Add columns first, remove old ones in a later release, because old and new code overlap during a deploy or rollback.
- D1 limits that have bitten before: 100 bound values per statement, `LIKE` patterns of 50 bytes (use `INSTR`), few terms in a compound `SELECT`.
- Every database call is a trip to another city. Ask for everything in one `readAll`, write everything in one `batch` (each counts as one call), and never query inside a loop. The free plan ends a request after 1,000 calls, 50 in older documentation.
- The free plan allows 10 ms of CPU per request. Heavy jobs run in small parts that the browser asks for one by one, see `products/import/part` and `backup/part`.
- A new table with business data also goes into `BACKUP_TABLES` and into `ORDER` in `scripts/restore-backup.ts`.

## Never change without the owner's written approval

1. Prices, discounts, delivery charges, minimum order, stock, or how any of them is calculated.
2. The server alone calculates totals. Nothing priced by the browser is ever trusted.
3. A bKash or Nagad payment counts as paid only after a person has matched it. A gateway payment only after our server has confirmed it with the provider.
4. Order steps, and what cancelling or returning does to stock.
5. Ingredients, usage and "suitable for" stay hidden until the owner ticks them as checked.
6. Bird-health texts. No medicine names, doses, diagnoses or treatment. Only the owner or a veterinarian may mark a guide as reviewed.
7. No live-bird sales. A licence question is open, see the owner's list.
8. Who can see an order, who can see what in the dashboard, how long customer data is kept.
9. Return policy, delivery promises, terms, privacy page.
10. Paid services, new outside services, or sending customer data anywhere.
11. Addresses of published pages. Links on Facebook and Google would break.
12. Bengali as the first language.

## Never invent

Product names, ingredients, nutrition, weights, prices, stock, benefits, safety claims, contact details, reviews,
delivery times, channel statistics. If a fact is missing, leave the field empty, or write
`[মালিক ঠিক করবেন: ...]`, and tell the owner. Pages with that marker cannot be published, on purpose.

Prices in screenshots the owner once sent were rough notes. They are not in the project and must not be added.

**Still waiting for the owner:** contact details, delivery charges, bKash and Nagad numbers, the product list,
return and delivery policy, trade licence and DBID, feed-licence question, review of the five draft guides.
Full list: [docs/06-owner-decisions.md](docs/06-owner-decisions.md).

## Style

- Bengali texts: short, spoken, polite "আপনি". Say what happened and what to do next. Keep English words the owner already uses (Order, bKash, WhatsApp, CSV).
- Comments explain why, not what. English in code, Bengali in everything the owner or customer reads.
- Never change a shared component by adding a second Tailwind class of the same kind (`grid-cols-2` on top of `grid-cols-4`). The order in the CSS file decides which one wins, not the order in `className`. Add a variant or a prop.
- Design tokens live in `app/app.css`. Yellow is for the single most important action on a screen. Contrast at least 4.5:1, tap targets at least 44px, no sideways scrolling at 320px. The browser tests measure this.

## Before you say it is done

- [ ] `npm run check` passes. For page changes, `npm run test:e2e` too. Report the real numbers
- [ ] New behaviour has a test. A fixed bug has a test that failed before
- [ ] No test was deleted or loosened to make it pass
- [ ] No secret, customer data or backup file in the change
- [ ] `CHANGELOG.md` has a line, and a manual was updated if the owner would notice the change
- [ ] You said plainly what you did not test
