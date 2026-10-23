# ARCHII-MAIN (the app is called **ARCHII Dashboard**)

The one app for ARCHII's operations: the **quotation generator** and the **shipment / order-tracking dashboard**, merged. Everything is built in this folder from 2026-10-23. Workspace overview: `../CLAUDE.md`. The plan: `PLAN.md`.

## Where things stand

- **Done (2026-10-23): step 1, the move.** The quote generator was copied byte-for-byte from `../ARCHII-QUOTE` (67 files verified identical) and runs here unchanged. 47 tests, typecheck, lint and production build all pass.
- **Done (2026-10-23): step 2 Part A, the shell.** `src/shell/` holds the frame: slim icon rail (hover names), thin top bar with theme toggle, dark by default (light toggle, remembered in localStorage), `#/page` addresses (no router library), and a placeholder page for everything not built. The quote generator runs inside it as **Quotes** (lazy-loaded, stays mounted once opened so nothing typed is lost). `src/App.css` is now nested under `.quotes-page` and takes its colours from the shell theme, so Quotes is dark too; the PDF preview stays white. Restore point before this step: local commit `f9081d2`. 52 tests (47 original + 5 for routes), typecheck, lint and build pass.
- **Done (2026-10-23): step 2 Part B1, the Today page without the map.** `src/today/` (page, tracking list grouped by quote and collapsible, filters, search, detail panel with Overview / Timeline / Documents, journey bars, "Where everything is", summary tiles) reads typed demo data from `src/demo/demoTracking.ts` (shapes in `src/domain/tracking.ts`, rules in `src/today/logic.ts`). The top bar says DEMO DATA on this page. The map is a placeholder with the USA / World / Thailand buttons, which already switch the list and bars (USA = packages, 4 steps; World = containers, 3 legs; Thailand = containers, 4 steps). The app now **opens on Today** (`DEFAULT_ROUTE`). 77 tests (adds 25 for the Today logic and rendering), typecheck, lint, build pass; checked visually with a headless browser in dark and light mode (script idea: drive Edge through CDP, see scratch notes if needed).
- **Done (2026-10-23): step 2 Part B2, the live map** (`src/today/map/`). Three views (USA / World / Thailand), each drawn from `archii-map.json` (loaded lazily, ~110 KB, its own chunk): land, lakes, borders, interstates + shields, city names, hubs, truck / sea routes (travelled part solid, rest dashed and moving), pulsing markers, tooltip. Clicking a marker selects its card (and opens its quote group); clicking a card selects its marker; clicking empty map clears the selection (the detail panel hides); the map slides so the selected marker sits above the detail panel; the two buttons offer the other two views. `MapScene` is pure and synchronous (tested), `LiveMap` just loads the data. Marker positions and hub captions are demo data in `src/demo/demoMap.ts`. Gotcha: the minifier rejects `@keyframes` nested inside a style rule, so the map animations live at the end of `today.css`.
- **Done (2026-10-23): step 3, quote status.** Each quote now has `status` (Draft / Sent / Accepted / Rejected / Revised, set by hand), `revision` (R0, R1, ...; same quote number, not on the PDF), `depositPaid` + `depositPaidDate`, and `closed` (types in `src/domain/types.ts`, rules in `src/domain/status.ts`: `depositInfo`, `registerRows`, `filterRegister`, `acceptedTotals`, `withStatusDefaults` which loads older drafts as Draft / R0 / nothing paid). The editor has a **Status** panel (status, deposit paid + date, Closed, **New revision** = copy with same number, R+1, old one marked Revised, deposit carried over). Quotes has an **Editor | Register** switch; the **Register** (`src/ui/QuotesRegister.tsx`) mirrors the workbook's Quotation Control sheet (Order No., Customer, Value, Status, Deposited, To be paid; status filters, search, totals of open accepted quotes). Deposit state: none / unpaid ("Awaiting deposit") / partial / paid (paid >= required = deposit % of net). 102 tests. Local commit `d180ad4` holds everything before this step; this step is **not committed**.
- Not built on purpose: an "Open order" button on the tooltip / panel (no Orders page yet).
- **Done (2026-10-23): step 4, the link to Today.** Today's left column has a **Tracking | To order** switch. **To order** (`src/today/ToOrderPanel.tsx`, rules in `src/today/toOrder.ts`) lists real items from quotes that are Accepted + open + deposit paid >= required (or no deposit asked), grouped by quote, with photo, brand, spec, qty and no prices. Revision rule: if the newest revision is Draft/Sent, the newest earlier accepted version (`acceptedOn` set, status Revised) is still ordered from and shows an "R1 in progress" chip; once the new one is Accepted it swaps. Each item has an **Ordered** button (stores `orderedOn` on the quote item, copied to revisions, cleared on plain copies); ordered items fold into "Ordered (n)" with Undo. **Open quote** jumps to Quotes with that quote open. Today and Quotes talk through `src/storage/handoff.ts` (sessionStorage + window events) so Quotes never overwrites an item Today just marked. New field `Quote.acceptedOn` (older accepted quotes get their last-saved date). 117 tests. Everything after commit `d180ad4` (steps 3 and 4) is **not committed**. The tracking list, map and pipeline on Today are still demo data; only the To order tab is real.
- **Not done yet:**  shared database and login, Gmail. The other pages (Alerts, Calendar, Orders, Review, Projects, Sources, Settings) are placeholders; the preview in `design/preview/` shows how they should look.
- Local git: commits `f9081d2` (before the shell) and `d180ad4` (shell + Today + map). Ask the user before committing.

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
npx vitest run       # 117 tests
npx tsc -b
npx oxlint
npm run build
```

## Layout

```
src/shell/    dashboard frame: Shell, rail, theme, #/ routes, placeholders, the icon set
src/today/    the Today page (components + logic.ts, tested)   src/demo/   labelled demo data
src/domain/tracking.ts   shapes for vendor orders, packages, containers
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
- `design/map/geo2.cjs` (with `real-roads.cjs` and `minor-roads.cjs`; the USA roads are real Natural Earth shapes (download `ne_10m_roads.geojson` from github nvkelso/natural-earth-vector, pass it as the 5th argument), the truck routes are snapped onto them, town dots are faint; map file ~205 KB, 2026-10-23) builds the map data (needs the `world-atlas`, `us-atlas` and `@geo-maps/earth-lakes-10m` npm packages downloaded somewhere; run `node geo2.cjs <world-atlas dir> <us-atlas dir> <lakes geojson> <out.json> <ne_10m_roads.geojson>`; it is `.cjs` because this project is an ES-module project). `design/map/archii-map4.json` is the generated data; the app uses a copy at `src/today/map/archii-map.json` (keep the two in sync).
- Look agreed with the user: dark mode default with light toggle, near-black neutral greys with teal (#2ee6c5) accent; tight, dense layout; slim icon-only rail with hover names; icons WITH a short label inside content; picture of each item; status bars; no clutter.
- Today = four summary tiles on top, then tracking list (left, ~28% wide, grouped by quote number, collapsible, filters All/Problems/Moving/Arrived, icon-only filters when narrow) + live map (right, USA / World / Thailand buttons for the other two views, markers linked to list) with a docked detail panel (tabs Overview / Timeline / Documents, same height on every tab, route as newest-first checkpoints with an Upcoming section), then the "Where everything is" 8-step bar. Alerts has its own page. List and map select each other; clicking empty map clears the selection; first item is selected by default.
- Journey bars: USA view = 4 steps (To ship, In transit, Delivered, At forwarder) for packages; World view = 3 legs (USA, Ocean, Thailand) for containers; Thailand view = 4 steps (Arriving, Customs, Delivery, Installed). Problems turn only the affected step red (serious) or amber (check).
- Vendors: West Elm, Pottery Barn, Crate & Barrel, CB2, RH, Rejuvenation, Article, Arhaus, Williams-Sonoma (+ Waterworks, SOHO, Classic Brass). Portland freight forwarder confirms receipt by email.
