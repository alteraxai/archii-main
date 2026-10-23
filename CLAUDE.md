# ARCHII-MAIN

The one app for ARCHII's operations: the **quotation generator** and the **shipment / order-tracking dashboard**, merged. Everything is built in this folder from 2026-10-23. Workspace overview: `../CLAUDE.md`. The plan: `PLAN.md`.

## Where things stand

- **Done (2026-10-23): step 1, the move.** The quote generator was copied byte-for-byte from `../ARCHII-QUOTE` (67 files verified identical) and runs here unchanged. 47 tests, typecheck, lint and production build all pass.
- **Not done yet:** the dashboard shell (left rail, top bar, Today), the Quotes section wrapper, quote status and deposit, the Quotes register, the link to Today, shared database and login, Gmail.
- The existing screens are still the quote generator's own layout. They are re-skinned into the dashboard shell in the next step.

## Rules for working here

- Build everything in this folder. **Do not edit `../ARCHII-QUOTE`**: it is the untouched original, kept as a backup. `../ARCHII-WEBSITE` stays separate and untouched unless the user asks.
- **Git is local only** (`main` branch, no commits yet, no remote). Never push and never commit unless the user asks. The user may add a private GitHub backup later.
- Explain the plan and wait for approval before each build step. Keep changes small and easy to undo ("revert" means undo exactly the last change).
- Never put real bank details, keys or tokens in code or git. Demo data is always labelled as demo.
- Windows gotcha: in PowerShell 5.1, `Set-Content -Encoding utf8` writes a BOM and breaks JSON files (it broke `package.json` once). Write files with the Write tool, or `[IO.File]::WriteAllText(path, text, (New-Object Text.UTF8Encoding($false)))`.
- Port 5173 is shared with the old quote app: do not run both at once.

## Run

```
npm install
npm run dev          # http://localhost:5173 (also serves /api/inbox for the extension)
npx vitest run       # 47 tests
npx tsc -b
npx oxlint
npm run build
```

## Layout

```
src/domain/   quote totals, cost calculator, profit (rules only, no UI)
src/import/   product-page reading        src/pdf/   PDF template
src/storage/  QuoteRepository (browser IndexedDB today)
src/ui/       quote screens               server/    local product importer + extension inbox
extension/    Chrome extension (load unpacked; bump "reader vNN" in popup.html when popup.js changes)
design/       dashboard design reference (see below)
```

Quote generator details (business rules, shop reading, PDF layout, "Before production" list) are in `README.md`. Decisions made with the user:
- Prices THB VAT-inclusive, no VAT line, deposit 50%, import duty 30%, cost calculator follows `../ARCHII WORKING SHEET.xlsx`.
- Workbook W/D/H are the product's own size, not carton size (rugs: feet x 12, 0.5 in thick).
- Handling charge is the profit. Quote numbers are `AS-YYYY-NNN` counting from 101 per year. PDF file name `ARCHII Quotation AS-2026-101.pdf`.
- Real bank details and signatory live only in the browser, never in code.

## Merge plan (agreed 2026-10-23, user is the only user for now)

1. Move the quote generator in (done).
2. Dashboard shell around it: rail icons + top bar + Today, quotes under a lazy-loaded **Quotes** section.
3. Quote **status** (Draft / Sent / Accepted / Rejected / Revised), **revision**, **deposit required / paid / date**, **closed**, and a **Quotes register** mirroring the workbook's Quotation Control sheet (Order No., Customer, Value, Status, Deposited, To be paid). Order No. = quote number; revisions supersede earlier ones.
4. **Link:** a quote that is Accepted with deposit paid >= required (deposit % of net total) creates the project and its items on Today as **To order** (real product photos from the quote). Less than required = "Awaiting deposit", shown only in Quotes. Cancelled / backordered / unavailable items raise "needs quote revision". Selling prices, costs and profit stay in Quotes only.
5. Shared database + login (needed before it goes online at admin.archii.studio or before anyone else uses it), then Gmail reading and email matching per `PLAN.md`.

## Dashboard design reference (`design/`)

- `design/preview/` is the source of the clickable design preview (Design canvas artifact, demo data only): https://claude.ai/artifact/L79cWDtdnqqKybW7mrzSn1 . `Main.dc.html` = the page, `LiveMap.dc.html` = the map, `Glyph.dc.html` = icons, `ShipCard.dc.html`. Use it as the visual spec; it is not code to ship.
- `design/map/geo2.js` builds the map data (needs the `world-atlas`, `us-atlas` and `@geo-maps/earth-lakes-10m` npm packages; run `node geo2.js <world-atlas dir> <us-atlas dir> <lakes geojson> <out.json>`). `design/map/archii-map4.json` is the generated data (USA, world and Thailand land, lakes, borders, interstates, cities, truck routes).
- Look agreed with the user: dark mode default with light toggle, near-black neutral greys with teal (#2ee6c5) accent; tight, dense layout; slim icon-only rail with hover names; icons WITH a short label inside content; picture of each item; status bars; no clutter.
- Today = four summary tiles on top, then tracking list (left, ~28% wide, grouped by quote number, collapsible, filters All/Problems/Moving/Arrived, icon-only filters when narrow) + live map (right, USA / World / Thailand buttons for the other two views, markers linked to list) with a docked detail panel (tabs Overview / Timeline / Documents, same height on every tab, route as newest-first checkpoints with an Upcoming section), then the "Where everything is" 8-step bar. Alerts has its own page. List and map select each other; clicking empty map clears the selection; first item is selected by default.
- Journey bars: USA view = 4 steps (To ship, In transit, Delivered, At forwarder) for packages; World view = 3 legs (USA, Ocean, Thailand) for containers; Thailand view = 4 steps (Arriving, Customs, Delivery, Installed). Problems turn only the affected step red (serious) or amber (check).
- Vendors: West Elm, Pottery Barn, Crate & Barrel, CB2, RH, Rejuvenation, Article, Arhaus, Williams-Sonoma (+ Waterworks, SOHO, Classic Brass). Portland freight forwarder confirms receipt by email.
