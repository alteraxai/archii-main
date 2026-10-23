# ARCHII Quotation Generator

A local web app that builds ARCHII quotations as a live preview and a downloadable PDF. Version 1 is a single-user generator that runs on one computer. It is **not ready for team use or public deployment** (see "Before production").

## Run it

Requires Node.js 20 or newer.

```
npm install
npm run dev        # opens at http://localhost:5173
npm test           # calculation rules, pricing formula and PDF smoke tests
npm run typecheck
npm run lint
npm run build      # production bundle in dist/
```

## How to make a quote

1. Click **Load sample** to see the reference quotation (fictional client), or **New quote**.
2. The quote number is filled in automatically as `AS-YYYY-NNN`, counting from 101 each year (AS-2026-101, AS-2026-102, ...). A number from 101 up means the app made it. You can overwrite it with a number typed by hand (for example `AS-2026-006`); hand-typed numbers below 101 are never counted. In this version the count only sees drafts saved in this browser, so a shared register is still needed before team use. No revision suffix is shown on the quote.
3. Fill in the client, then add products: photo, brand, name, specification, finish, lead time, quantity and the THB unit price (VAT included).
4. Optional discount per product, as a percentage or a fixed THB amount. It applies to that line's total.
5. Optional **Cost calculator** on each product: enter the USD retail price and the size in inches to get a suggested price from the workbook formula, then use the rounded or exact figure as the unit price.
6. Check the live preview, then **Download PDF**.

## Importing products from a link

Open **Add products from links**, paste one link per line, click **Add and fetch**, then set the quantity. Each row can also be refreshed with its own **Fetch details** button.

It fills in brand, product name, finish, size (as `H x W x D"`), the photo and the retail price. Quantity, lead time and discount are never touched, and a unit price you typed is never replaced.

How a page is read, in order: (1) a normal request, (2) the same request through `curl`, (3) a real headless Chrome. The first one that returns product data wins.

What to expect from real shops (tested October 2026):

| Shop | Result |
|---|---|
| Waterworks | Works (through Chrome, about 15 s). Name, photo, USD price. No size on the page. |
| SOHO | Works. Name, photo, finish, size. The price is in GBP, so it is not used. |
| RH, CB2, Rejuvenation | Blocked. Even a real browser is refused. Brand is filled from the link; add the rest by hand. |
| Classic Brass | Page opens but publishes no product data. Name is guessed from the page title. |

Things to check after every import:
- **Price currency.** Only a USD price is used. A GBP or other price is shown in a note instead.
- **Finish and price.** A page shows the price of the finish it opens with, which may not be the finish you quote (the Waterworks towel ring page shows 750 USD, your sheet used 560 for Nickel).
- **Unit price.** It is suggested from the workbook formula only when the page gave both a USD price and a full size. Otherwise it stays 0 until you enter it.
- Shops change their pages and bot checks at any time, so this will stop working for some shops without warning.

**For shops that block this (RH, CB2, Rejuvenation and most large shops), use the browser extension** in `extension/`. It reads the product page in your own browser and sends it to the app's **Inbox**. Install steps and limits are in `extension/README.md`.

Limits: needs Chrome or Edge installed for step 3 (or set `CHROME_PATH`). The import runs inside the local dev server only (`server/`), so it exists with `npm run dev` and not in a plain static build. Only public http(s) addresses on ports 80/443 are fetched; private, local and cloud-metadata addresses are refused.

## Calculation rules (`src/domain`)

- Line total = quantity × unit price. All prices include VAT. There is no separate VAT line.
- Discount applies to the line total. Net total = subtotal − all discounts.
- Deposit = net total × deposit % (50% by default). Balance = net total − deposit.
- Amounts are rounded to 2 decimals at each step.
- The reference quotation is a test: subtotal 942,000, net 923,950, deposit 461,975.

**Cost calculator** follows `ARCHII WORKING SHEET.xlsx` (Price Calculation Sheet, columns G to T):
ex-work = retail USD × (1 + US tax) × exchange rate; CBM = W×D×H / 61,023.7; freight, insurance, duty, VAT, local charge and handling as in the sheet; suggested price = their sum.

Differences from the workbook, on purpose:
- **Import duty is 30%.** The workbook's formulas use the 30% "Handling Charge" cell as duty. The separate 10% "Import Duty" cell is never referenced.
- **TH local charge uses the correct formula from row 2** (`CBM / usable CBM × (haulage + customs)`). In rows 3 and below the workbook's references drift to wrong cells and show about 0, so this app's suggested prices are a little higher for large items.
- The rug pad is a normal separate line item. Nothing is treated as "included".

## Project layout

```
src/domain/    rules only: types, money rounding, quote totals, pricing formula (+ tests)
src/data/      default terms and the sample quote
src/storage/   QuoteRepository interface and the browser (IndexedDB) implementation
src/pdf/       the PDF template and page splitting (receives a finished quote and totals)
src/ui/        form, item editor, settings, drafts panel, preview hook
public/fonts/  Sarabun (Thai + Latin), SIL Open Font License
```

Calculation rules, data and the PDF template do not depend on the UI, so a shared database or a different template can be added without touching the rules.

## Where drafts are stored, and limits

- Drafts and pricing assumptions are saved automatically in **this browser's IndexedDB on this computer**.
- Not shared with other people or computers, and not backed up.
- Lost if you clear site data, use a private window, or change browser or the address (`localhost` port).
- Photos are resized to 480 px and stored inside the draft.
- **Export draft** saves a `.json` file you can keep or move; **Import draft** loads it again.
- Duplicate copies a draft with a blank quote number and today's dates.

## PDF notes

- A4 landscape. Product pages repeat the table heading on every page; totals, payment details and signatures sit on the last product page. The final page is the Terms & Conditions.
- Rows never split across pages. Up to 5 rows per full page and 4 on the last product page.
- Thai text is supported. Long Thai text without spaces may not wrap at word boundaries; put spaces where a line break is acceptable.
- The preview is the real PDF, rebuilt about 0.7 seconds after you stop typing.

## Before production (team use)

Not done in v1, and required before sharing with the team or deploying:

1. **Login and access control, enforced on the server.** Invitation-only accounts and roles. Do not rely on hiding pages in the browser.
2. **Shared database** (for example Postgres/Supabase) implementing `QuoteRepository` and a settings repository, with row-level permissions.
3. **Private file storage** for product photos and exported PDFs (private bucket, signed URLs). Today photos are inside the draft.
4. **Server-side quote numbering** and a quotation register (the workbook's Quotation Control sheet): unique numbers, status, deposits.
5. **Real company details**: bank account, signatory, logo. v1 uses placeholders (`src/data/factory.ts`).
6. **Deployment safeguards**: a separate Vercel project (for example a private subdomain) behind authentication; never deploy this build publicly with real data. Keep environment variables and secrets out of git.
7. **Audit trail and backups** for quotes; legal review of the Terms & Conditions text.
8. **Server-side validation** of totals (recalculate with `src/domain`, do not trust browser values).
9. **The link importer needs a hardened home.** Today it is an open endpoint on the dev server. In production it must sit behind login with rate limits, and the headless browser must run in an isolated container with restricted network access (it follows redirects and loads page resources itself).
10. **Team extension and shared inbox.** Phase 1 sends products to the app on the same computer, using a local file `.data/inbox.json`. For the team, the extension must send to the shared server with each person logged in, each with their own inbox, and be published as a private Chrome Web Store extension.
11. **Terms of use of the shops.** Check that reading their pages and photos for quotations is acceptable to you.
12. **Later features**: AI product extraction, supplier integrations, advanced pricing rules, revision tracking.
