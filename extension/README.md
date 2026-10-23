# ARCHII Quote Helper (browser extension, phase 1)

Adds the product on the page you are looking at to the ARCHII quotation generator. It reads the page in **your own browser**, so shops that block automatic readers (RH, CB2, Rejuvenation and others) see a normal visitor.

Phase 1 sends products to the generator running on **the same computer** (`http://localhost:5173`). Sharing between team members needs the shared server, which is not built yet.

## Install (Chrome or Edge)

1. Start the generator: in the project folder run `npm run dev`.
2. In the browser open `chrome://extensions` (Edge: `edge://extensions`).
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose this `extension` folder.
5. Click the puzzle-piece icon in the toolbar and **pin** ARCHII Quote Helper.

Chrome shows a "developer mode extensions" warning when it starts. That is normal for an unpacked extension.

## Use

1. Open a product page on a shop site. **Choose the finish and size first**, so the page shows the price you want to quote.
2. Click the ARCHII icon. The popup shows the product name, the price it sees on screen and the options that look selected.
3. Click **Add to ARCHII**.
4. In the generator, open **Inbox from the browser extension** and click **Add to quote** (or **Add all**). The row gets brand, name, finish, size text, photo and the USD price. Enter the quantity.
5. The row's cost calculator is filled from the product size (rugs in feet are flat, 0.5 in thick), as in your workbook, and the unit price is suggested from it. Check the size and the price.

## What it reads

- The page's product data (name, brand, photo, size, finish) and the price shown on screen.
- Prices marked "was", "save", "per month", "financing", shipping or tax are ignored. If the page data and the screen show different prices, the screen price is used and a note tells you.
- The photo is downloaded by the generator, not the extension.

Always check: finish, price and size. The popup and the inbox list anything it was unsure about.

## Troubleshooting

| Message | What to do |
|---|---|
| "The ARCHII app is not running at http://localhost:5173" | Run `npm run dev` in the project folder, or change **App address** at the bottom of the popup if it runs on another port. |
| "Open a product page on a shop website first" | The popup only works on normal web pages, not on the extensions page or a new tab. |
| "This page cannot be read by the extension" | Reload the product page and click the icon again. |
| Price "not found" | The page shows its price in a way the extension does not recognise, or in another currency. Only dollar prices are read. Enter the USD price in the cost calculator. |
| Photo missing | The shop's image server refused the download. Upload the photo in the row. |

## Safety

- It only reads the page when **you click the icon** (Chrome's "activeTab" permission). It does not run in the background and does not read other tabs.
- It can only talk to the generator on your own computer (`localhost`).
- The generator accepts products only from this extension, not from other web pages.

## Status and limits

- Tested in real Chrome on a fixture product page (price, finish, photo and inbox all worked) and on the live SOHO and Classic Brass pages.
- **Not yet tested on the live pages of RH, CB2, Rejuvenation, West Elm, Pottery Barn, Crate & Barrel, Article, Arhaus, Williams-Sonoma and Waterworks.** These shops block automated test browsers, so they have to be tried in a normal browser. Expect to adjust how price and finish are read for some of them.
- Not yet available: a shared inbox for the team, login, installing from the Chrome Web Store.

## Ordering panel (version 0.2)

When you press **Buy** next to an item on the app's **To order** page, the shop page opens with a small panel in the top-right corner (about 320 px wide). It shows the item's **photo with the quantity on it** (a gold ×4 badge), the name, the quote number, **each choice to make** (finish, fabric, size), the shop price and the day it was read. Type the shop's order number (optional) and press **I ordered it**: the app marks the item as ordered. The **–** button shrinks the panel to a small gold tab ("ARCHII · ×4") and the **×** closes it.

- It appears only on the supported shops (West Elm, Pottery Barn, Crate & Barrel, CB2, RH, Rejuvenation, Article, Arhaus, Williams-Sonoma, Waterworks, SOHO, Classic Brass), and only for pages opened with the Buy button. The panel's text comes from the app on your computer, never from the shop, and the part of the address after `#` is not sent to the shop.
- It needs the app running (`npm run dev`), like the Add button.
- After updating the extension files, open `chrome://extensions` and press the reload arrow on **ARCHII Quote Helper** (the new version asks for a background worker and the shop list above).
- Items captured before this version only have their finish and size as text; the panel shows those. Capture the product again to save every choice the page showed.
