# ARCHII Dashboard — Plan

**Update 2026-10-23: the dashboard and the quote generator are being merged into one app in `ARCHII-MAIN`** (see `CLAUDE.md` there for the merge steps, quote status/deposit rules and the Quotes register). Quotes become a section of this app, quote number = project = Order No., and accepted quotes with a paid deposit create the "To order" items on Today. The shared database and login described below now serve both. The rest of this plan (Gmail as the data source, parsers per vendor family, alert rules, milestones) still applies; the milestone list should be read with the quote generator already in place.

Status: nothing deployed. The quote generator is copied in and working; the dashboard itself is still only a design preview (`design/`).
Date: 2026-10-23. Based on the user's ChatGPT brief, with the changes listed in section 0.

---

## 0. Changes from the original brief

| Original brief | Changed to | Why |
|---|---|---|
| Vendor connectors that sign in to vendor accounts | **Gmail is the main data source.** Account sign-in automation is dropped. | No public order API exists for these retailers (to my knowledge). Sign-in automation is fragile, blocked by bot and MFA checks, and likely against their terms. Every vendor already emails order, shipping, delay and cancellation updates. |
| 9+ separate vendor connectors | **~5 email "families"** | West Elm, Pottery Barn, Williams-Sonoma and Rejuvenation are one company (Williams-Sonoma Inc.), and Crate & Barrel and CB2 are one company. Each company's emails share a similar format. |
| Track every physical unit | **Order line → quantity → packages** in V1. Per-unit labels come later. | This covers split shipments and partial deliveries without extra work. |
| Portland warehouse workflow (scan, inspect, photo) | **The forwarder's emails are the proof of receipt.** "Received at forwarder" is marked from their emails. | The warehouse belongs to a forwarder, and you communicate with them by email. |
| Many roles from day one | **Single user (owner) first**, with roles kept in the data model | Only you will use it at first. |
| No link to the quote app | **Planned link to ARCHII-QUOTE.** Projects can carry the quote number (AS-YYYY-NNN). A shared backend comes later. | The quote app's "phase 2" needs the same database and login. |
| LINE notifications | **In-app alerts + a daily email digest** in V1; LINE OA later | LINE Notify was shut down in 2025. The LINE OA Messaging API has a monthly message quota. |
| Assumed the website is a Node.js app | **The website is a static site** (plain HTML/JS on Vercel, with no database, login or server code). The dashboard is a separate app. | Verified by inspecting the code. |

---

## 1. Understanding of ARCHII Studio

ARCHII buys premium American furniture for customers and designers in Thailand. The flow is: quote → deposit →
ARCHII buys from US retailers → vendors ship to a **freight forwarder's warehouse in Portland, OR** → the forwarder
consolidates the goods into a container to Thailand → customs → delivery and installation.

**The problem:** one project produces many vendor orders. Each order has many lines, each line may ship in several
packages on different dates, and every vendor has its own website and emails. Today this means visiting sites and
reading emails one by one. **The goal is one screen that shows what needs action, with everything else quiet.**

Hardest operational questions to answer today:
1. Has everything for a project actually reached the forwarder, not just been reported "delivered"?
2. Which items are backordered or delayed, and do they threaten the next container?
3. Which orders have gone quiet (no update for a long time)?

## 2. Existing codebase (verified)

| | ARCHII-WEBSITE | ARCHII-QUOTE |
|---|---|---|
| Stack | Static HTML/CSS/JS, one small React bundle (Instagram), live-server for dev | React 19 + Vite + TypeScript, @react-pdf/renderer |
| Hosting | Vercel (`vercel.json` rewrites), GitHub `alteraxai/adencollections`, branch `main` | Local only (`npm run dev`), git repo without commits |
| Database | None | Browser IndexedDB only |
| Login | None | None |
| Integrations | Web3Forms contact form | Chrome extension → local `/api/inbox` |
| Reusable | Brand list (`site-content.js`), logo, colours | Money/pricing code, TypeScript setup, test setup (vitest, oxlint) |
| Leave untouched | Everything, unless asked | Everything, unless asked |

**Unknown:** which Vercel plan is used (Hobby or Pro), and who controls the DNS for archii.studio.

## 3. Product strategy

The source of truth is a database that **you** own. Vendor emails, carrier tracking and forwarder emails are inputs.
Every status shown records where it came from (which email or API, and when). The system has three layers:
1. **Record:** orders, lines, packages, receipts, entered by hand or filled in from emails.
2. **Automate:** read vendor emails from Gmail → parse → update records. Anything the parser isn't sure about goes to a review queue instead of being guessed.
3. **Attend:** rules turn the data into alerts (backordered, delayed, delivered but not received, gone quiet).

It should be useful from Milestone 1 (manual entry) and become more automatic each milestone after that.

## 4. Vendor integration feasibility

Based on general knowledge, **not yet checked against your real emails.** Confidence goes up once sample emails are read (Milestone 2).

| Vendor family | Public order API | Signed-in order tracking | Emails usable | Tracking numbers | Sign-in automation | Approach | Confidence |
|---|---|---|---|---|---|---|---|
| Williams-Sonoma Inc. (West Elm, Pottery Barn, Williams-Sonoma, Rejuvenation) | No (not known) | Yes, on each site | Yes: confirmation, shipped, delay, backorder | Parcel items: usually yes. Furniture: white-glove/freight, often without a parcel number | Not recommended | Email parser (one family parser, brand-specific tweaks) | Medium |
| Crate & Barrel / CB2 | No (not known) | Yes | Yes | Parcel: yes. Furniture: delivery partner, often scheduled | Not recommended | Email parser | Medium |
| RH | No (not known) | Yes | Yes. Many items are "special order" with long lead times | Furniture: RH's own home delivery, usually no parcel number | Not recommended | Email parser + manual dates | Medium-low |
| Arhaus, Article | No (not known) | Yes | Yes | Mixed | Not recommended | Email parser (later) | Low until samples are seen |
| Waterworks, SOHO, Classic Brass | No (not known) | Varies | Probably | Mixed | Not recommended | Manual entry, parser if volume is high | Low |
| Forwarder (Portland) | — | — | Yes (your main channel) | Their own references | — | V1: you link a forwarder email and mark items received. Later: parse their reports if they follow a pattern. | High for manual, unknown for automatic |

**Carrier tracking (parcels):** UPS, FedEx and USPS each offer free developer APIs. Each needs an account and OAuth keys
that **you** create; I'll guide you through it. Freight and white-glove carriers mostly have no API, so their status
comes from emails or manual dates.

**Gmail access, two options:**
- **A (recommended): Gmail API, read-only, limited to vendor and forwarder senders.** It can also import past orders.
  Watch out: a Google Cloud app left in "Testing" mode loses its sign-in every 7 days. For personal use, switch the app
  to "In production" (unverified) and accept Google's warning screen once. If archii.studio uses Google Workspace, an "Internal" app avoids this.
- **B: a Gmail filter forwards vendor emails to an inbound-email service** that posts them to the dashboard.
  The dashboard never touches your inbox, but it needs a paid inbound service or DNS setup, and can't import past emails.

## 5. System architecture

```mermaid
flowchart LR
  subgraph Sources
    G[Gmail<br/>vendor + forwarder emails]
    C[UPS / FedEx / USPS APIs]
    M[Manual entry]
  end
  subgraph Vercel["admin.archii.studio (Vercel)"]
    UI[Dashboard UI<br/>React + TS]
    API[API functions]
    SYNC[Sync jobs<br/>gmail, carriers, rules]
  end
  CRON[Scheduler<br/>every 15-30 min] --> SYNC
  G --> SYNC
  C --> SYNC
  M --> UI --> API
  SYNC --> DB[(Postgres<br/>managed)]
  API --> DB
  SYNC --> RULES[Attention rules] --> DB
  RULES --> MAIL[Daily digest email]
```

- **App:** a new project in `ARCHII-DASHBOARD/`: React + Vite + TypeScript UI (same as ARCHII-QUOTE) plus Vercel
  Functions for the API. Separate from the website; served at `admin.archii.studio`.
- **Database:** managed Postgres (Neon or Supabase, free tier at first), with Drizzle ORM and versioned migrations.
- **Login:** Google sign-in that only allows your email address. Roles live in the database for later.
- **Background work:** short, repeatable jobs (read new emails since the last run, refresh tracking, run rules).
  Email sync doesn't need a long-running worker. Note: Vercel **Hobby** runs cron jobs only once a day and is meant
  for non-commercial use. Options: Vercel Pro (~$20/mo), or a free external scheduler calling a protected endpoint.
- **Parsers:** one module per email family. Each email is stored once (Gmail message id = dedupe key). A parser
  that fails or isn't confident puts the email in **Review**. One broken parser never stops the others.
  Every parser is tested against real saved emails.
- **Secrets:** Vercel environment variables. The Google refresh token is encrypted in the database. No passwords stored.
- **Monitoring:** a sync log table (last run, last success, errors per source) shown on the Sources page; Vercel logs.
- **Backups:** daily backups from the managed Postgres service, plus a manual export.
- **AI:** not used for tracking or alerts. It may later help classify unknown emails in the Review queue.

## 6. Database (V1 core, built to grow)

```mermaid
erDiagram
  PROJECT ||--o{ VENDOR_ORDER : has
  CUSTOMER ||--o{ PROJECT : owns
  VENDOR ||--o{ VENDOR_ORDER : receives
  VENDOR_ORDER ||--o{ ORDER_LINE : contains
  VENDOR_ORDER ||--o{ PACKAGE : ships_in
  PACKAGE ||--o{ PACKAGE_LINE : holds
  ORDER_LINE ||--o{ PACKAGE_LINE : fulfilled_by
  PACKAGE ||--o{ TRACKING_EVENT : history
  PACKAGE ||--o{ RECEIPT : received_as
  ORDER_LINE ||--o{ STATUS_EVENT : history
  SOURCE_EMAIL ||--o{ STATUS_EVENT : evidence
  ALERT }o--|| ORDER_LINE : about
  ALERT }o--o| PACKAGE : about
  ALERT ||--o{ ALERT_EVENT : history
  SHIPMENT_TH ||--o{ PACKAGE : consolidates
```

| Table | Key fields |
|---|---|
| `vendor` | name, email family, sender domains, active |
| `customer`, `project` | name, designer, ARCHII ref, quote number (AS-YYYY-NNN), status |
| `vendor_order` | ARCHII id (e.g. `ARC-00123`), vendor order number (original), order date, project, totals in USD |
| `order_line` | ARCHII id (`ARC-00123-L02`), product name, SKU, options, qty ordered / cancelled, vendor status, ARCHII status, current ETA, original ETA |
| `package` | ARCHII id (`ARC-00123-P01`), carrier, tracking number, service type (parcel / freight / white-glove), shipped, ETA, delivered at |
| `package_line` | package ↔ order line with qty, so one package can hold many lines and one line can span many packages |
| `tracking_event`, `status_event` | timestamp, status, raw text, source (email id / API / manual) |
| `receipt` | received at forwarder (date, qty, condition, note, link to forwarder email) |
| `shipment_th` | container or consolidation to Thailand (later milestone; table exists early) |
| `source_email` | Gmail message id (unique), sender, subject, received at, parse status, parser used |
| `alert`, `alert_event` | rule, severity, dedupe key, state (open / acknowledged / resolved), notes |
| `user`, `sync_run` | single owner now; sync logs per source |

Split shipments, partial deliveries and backorders are handled because the quantity sits on `package_line` and the
status sits on `order_line` with full history. Returns and replacements become a new line linked to the original.

## 7. Dashboard UI (exception-first)

Navigation: **Attention · Orders · Arrivals · Review · Projects · Sources · Settings**

- **Attention (home):** counters (active items / normal / arriving soon / need attention), then the alert queue sorted
  by severity. Each alert shows what happened, its evidence (which email), and Acknowledge / Resolve / Note buttons.
- **Orders:** a searchable table (vendor, order no., project, item, status, ETA, tracking no., received or not).
- **Order detail:** lines on the left, packages on the right, each with vendor status and ARCHII status, a timeline
  of every change, and links to the source emails.
- **Arrivals:** what is expected at the forwarder this week and next; delivered but not yet confirmed received.
- **Review:** vendor emails the parser couldn't handle confidently. You confirm or fix them, and it learns nothing automatically.
- **Sources:** Gmail connection, last sync, errors, and status of each parser and carrier API, always shown truthfully.
- **Settings:** alert thresholds (e.g. ETA slip > 7 days, no update > 14 days, delivered-not-received > 5 days).

Look: clean, dense tables in ARCHII branding (logo, colours from the website), desktop-first and readable on a phone.

## 8. MVP scope

**Must have (V1)**
- Login (your Google account only), deployed at admin.archii.studio
- Manual entry of projects, orders, lines and packages; status history
- Gmail read-only sync + store vendor emails + import past emails
- Parsers for the Williams-Sonoma Inc. family and Crate & Barrel / CB2, with a Review queue for everything else
- Attention rules: cancelled, backordered, ETA slipped, delivered but not received, quiet too long
- Mark items received at the forwarder (linked to the forwarder's email)
- Daily digest email to you

**Should have (V1)**
- RH parser; UPS/FedEx/USPS tracking; CSV export

**Future**
- Arhaus/Article/others parsers, Thailand shipments and containers, link to ARCHII-QUOTE and shared login,
  team roles, LINE OA, designer and customer portals, landed cost, invoices, AI help in Review

**V1 acceptance criteria**
1. Every West Elm / Pottery Barn / Williams-Sonoma / Rejuvenation / Crate & Barrel / CB2 order email in the last 90 days creates or updates the right order, with no duplicates after a re-sync.
2. No email is silently ignored: each one is either applied or in Review.
3. A backorder or cancellation email creates exactly one high-priority alert, linked to the line, within one sync cycle.
4. The Sources page never shows "connected" or "synced" unless the last run actually succeeded.
5. No page or API works without login; sample/demo data is clearly labelled.

## 9. Milestones

| # | Objective | Done when | Main risk |
|---|---|---|---|
| M0 | Foundation: project setup, database, schema, Google login, deploy to admin.archii.studio | You can sign in; nobody else can | DNS and Vercel plan access |
| M1 | Manual orders: enter and edit orders, lines, packages; Orders and Order detail pages | You can track a real order by hand | — |
| M2 | Gmail sync: connect read-only, store vendor and forwarder emails, import past emails, Sources page | All vendor emails appear in Review, no duplicates | Google app setup (7-day token gotcha) |
| M3 | Parsers: WSI family first, then Crate & Barrel / CB2, then RH, each tested on real emails | Acceptance criteria 1–2 for those vendors | Email formats vary; furniture vs parcel emails differ |
| M4 | Attention engine + daily digest | Acceptance criterion 3; digest arrives daily | Too many alerts → tune thresholds |
| M5 | Carrier tracking (UPS/FedEx/USPS) | Parcel status updates automatically | API sign-up approvals |
| M6 | Forwarder receipts and Thailand shipments | Delivered-not-received alert works; packages grouped per container | Forwarder emails may not follow a pattern |

Each milestone: I explain the change first, build it, run typecheck/lint/tests, and show you the result before the next one.

## 10. Costs (estimates, to be confirmed at setup)

| Item | V1 estimate | Assumption |
|---|---|---|
| Vercel | $0 (Hobby) or ~$20/mo (Pro) | Pro if you want frequent built-in cron jobs and commercial-use terms |
| Postgres (Neon/Supabase) | $0 → ~$20/mo | Free tier covers a single user for a long time |
| Gmail API | $0 | Within free quotas |
| UPS/FedEx/USPS APIs | $0 | Normal tracking volumes |
| Digest email (e.g. Resend) | $0 | Free tier, one email per day |
| Optional scheduler | $0 | Free external cron service if you stay on Hobby |
| **Total** | **~$0–40 / month** | Browser automation (not planned) would add a server plus ongoing repair time |

## 11. Risks

| Risk | Mitigation |
|---|---|
| Vendor email formats change | Per-family parsers with tests on saved real emails; a failed parse goes to Review, never silently wrong |
| Furniture delivered by freight/white-glove without tracking | Service type on each package; ETA from emails or manual entry; "quiet too long" alert |
| Carrier says "delivered", forwarder hasn't confirmed | Separate receipt record; delivered-not-received alert |
| Orders placed from another inbox or by phone | Manual entry always available; a later option to add a second inbox |
| Google token expiry or revoked access | Sources page shows it immediately; the digest says "Gmail not synced since …" |
| Sensitive data on a public subdomain | Login required for everything from M0; allowlist of one email; no secrets in code |
| Overbuilding | Strict milestone order; each milestone usable on its own |

## 12. Decisions needed

1. **Permission to read the vendor emails** in your Gmail now (read-only, only from vendor senders) to check real formats before finalising the parsers. Which account: bird.anatta@gmail.com or another? Is it @gmail.com or Google Workspace?
2. **Vercel plan:** stay on Hobby (free scheduler workaround) or Pro (~$20/mo)?
3. **Forwarder:** name and one sample email they send when goods arrive.
4. **Projects:** should every vendor order belong to a project/customer? Use the quote number as the reference?
5. **Gmail option A or B** (section 4). I recommend A.

## 13. Recommended plan

Build a separate, login-protected dashboard at admin.archii.studio (React + TS, Vercel Functions, managed Postgres).
Gmail is the automatic source, the forwarder's emails confirm receipt, and alerts are rules-based. Start with manual
entry (useful right away), then Gmail sync, then parsers per vendor family checked against your real emails, then
alerts and the digest, then carrier tracking and forwarder/container tracking. The public website stays untouched.
