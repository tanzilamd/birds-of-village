# Birds of Village

@AGENTS.md

## For Claude Code

- Read `AGENTS.md` above first. It holds the rules, commands and the list of things that need the owner's approval.
- For a change to one page, read that route, its service and `app/components/admin/parts.tsx` or `app/components/ui.tsx`. You rarely need more.
- `npx tsc --noEmit` is the quickest check while working. `npx vitest run tests/integration/orders.test.ts` runs one file.
- Two servers on one project: the browser tests use port 4180 and their own database in `.wrangler/e2e`, so a running `npm run dev` is not disturbed.
- Talk to the owner in simple Bengali. Avoid jargon, and say what they should check on their phone.
