# SquareFoot Innovations: cut list, optimizer and billing

The app runs in the browser, with its data in Supabase. It can be hosted on Vercel, or run on a computer in the office. It has three parts: `apps/web` (the screens), `apps/server` (logins, jobs, bills and the products list, in a Postgres database) and `packages/core` (sizes, cut list, sheet optimizer, costing, GST and numbering).

## Setup

Needs Node 22.13 or newer and pnpm 10.

```bash
pnpm install
pnpm start      # for daily use: http://localhost:8080, and its window shows the address for other computers
pnpm dev        # for changing the app: http://localhost:5173
pnpm desktop    # the same app in a window of its own, to try out
pnpm installer  # makes the installer for Windows
pnpm test
pnpm typecheck
```

All three use the same data. Without a `.env` file, that is a small database of its own in the `data` folder, for trying things out. The first time, the app asks you to make the owner's login. That only works on the computer that runs it, never over the internet.

**A new business starts empty.** There are no customers, jobs or made-up prices. The Job screen lists what the owner has to enter first: prices, labour and margin in Setup, and the GSTIN, address and HSN code under My company. A job can't be quoted while something it uses has no price, and no bill can be made while the company details are incomplete.

**Starting again with an empty database:** download a backup first. Then make a new Supabase project and put its address in `.env` and in Vercel. Without Supabase, stop the app and rename the `data` folder.

**Other computers** need to be on the same network, and Windows may ask to allow Node.js through the firewall. Allow private networks only. On the office network the pages and passwords aren't encrypted, so use passwords you use nowhere else. Over the internet, use Vercel, which encrypts everything.

**Backups:** when the app runs on a computer, it saves one each day in `data/backups` and keeps the last 30. **My company → Download a backup** gives one at any time, also on Vercel. With Cloudflare R2, one also goes there every day. A backup can be put in a new, empty database:

```bash
pnpm restore-backup squarefoot-2026-12-24.json.gz
```

**Forgot the owner's password?** Run this with the login name. Without Supabase, stop the app first.

```bash
pnpm reset-password owner
```

`PORT` and `SQUAREFOOT_DATA` (another data folder) can be set as environment variables.

`packages/core` is plain TypeScript with no React or browser code, so that Electron and React Native can use it later. Lengths are whole mm, money is whole paise, and edge band and sunmica thickness is whole microns. Sizes are shown in the unit chosen in Setup but always kept in mm.

The 3D view uses [three](https://threejs.org). It is loaded only when a 3D view is shown, and is part of the build, so it works without internet.

## Desktop app

`pnpm desktop` opens the app from this folder in a window of its own, with Electron. The first time, it downloads Electron, which needs internet.

`pnpm installer` makes `apps/desktop/release/out/SquareFoot-Setup-1.0.0.exe`. Run it on a Windows computer with 64 bits. Give this one file to the others: they need no Node.js and none of this code. Windows installs it for the person who opens it, without an administrator.

**The first time, the installed app asks where the data is:**

- **Shared by the office:** enter the address of the app on Vercel. Everyone works with the same jobs and bills. The computer only shows the pages, so the database password and other keys are never on it.
- **Only on this computer:** the app keeps its own data and works without internet. It is not shared with anyone. The data and its daily backups are in `%APPDATA%\SquareFoot Innovations\data`.

**File → Change where the data is** asks again. Nothing is deleted or copied by that. To move data, use a backup.

- **"Windows protected your PC"** shows up while installing, as the installer isn't signed. Choose **More info → Run anyway**. A code signing certificate for the company takes this away.
- **New versions:** with the address of the office, new pages come by themselves with every deploy. A new installer is needed only when the window itself changes, or for "Only on this computer". Raise `version` in `apps/desktop/package.json`, run `pnpm installer` and install it over the old one. The data stays.
- **Uninstalling** keeps the data too. Delete the folder above to remove it.
- **Print or save PDF** shows a preview first, with a print button. The menu shows up with the Alt key.
- Without Supabase, only one of `pnpm desktop`, `pnpm start` and `pnpm dev` can be open at a time, and the app says so. The installed app has data of its own.

To reset a password or restore a backup in an app that keeps its data only on that computer, close it and point the command at its folder, in PowerShell:

```powershell
$env:SQUAREFOOT_HOME = "$env:APPDATA\SquareFoot Innovations"
pnpm reset-password owner
```

`apps/desktop` only has the window. The server is that of `apps/server` and the pages are those of `apps/web`, so a change to those is in both.

## Supabase

1. Make a project at supabase.com, in the region Mumbai (`ap-south-1`).
2. Choose **Connect → Transaction pooler** and copy the address. Put your database password in it. If the password has signs such as `@`, `#` or `/`, make one with only letters and digits instead.
3. Copy `.env.example` to `.env` and put the address after `DATABASE_URL=`.
4. Run `pnpm start`. The tables are made by themselves.

**To bring along what you made before**, first download a backup under My company. After step 3, run `pnpm restore-backup` with that file, and only then `pnpm start`. This works only while the new database has no owner yet.

The tables are in a schema named `squarefoot`, which Supabase's own web API doesn't show, and only the server reads them. Leave that schema out of **Exposed schemas** in Supabase.

Supabase's free plan pauses a project after a week without use and has no backups. Use a paid plan for real bills.

## Cloudflare R2: PDFs of bills and daily backups

Every bill is complete in the database, so the app works without R2. With it, a PDF of each bill is also stored in a private bucket when the bill is made, and another one if it is cancelled. A backup of everything goes there every day.

1. On dash.cloudflare.com, open **R2 Object Storage** and make a bucket, such as `squarefoot-bills`. Leave public access off.
2. Choose **Manage API tokens** and make a token with **Object Read & Write**, for that bucket only.
3. Put the four values in `.env`, and in Vercel under **Environment Variables**: `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`. Restart the app, or deploy again.
4. **My company → PDFs of bills** shows how many are stored. **Store the rest** does those from before, and any that failed.

The files are named by financial year and number: `bills/26-27/SFI-26-27-0001.pdf`. If R2 can't be reached, the bill is still made and its PDF waits.

**Daily backups** need one more value on Vercel: `CRON_SECRET`, a long random text of your own, with at least 16 letters and digits. Vercel then makes the backup every night after 2 o'clock. With `pnpm start` or the desktop app, it happens by itself while they run.

- **My company → Backup** shows the day of the last one, and warns if it is more than two days old. **Make a copy in Cloudflare now** tries it.
- They are named `backups/squarefoot-2026-12-25.json.gz`. Those of the last 30 days are kept, and that of the 1st of every month for good.
- To go back to one, download it in the Cloudflare dashboard and use `pnpm restore-backup` with a new, empty database. Try this once before you rely on it.
- They have all customers, bills and logins in them, though no readable passwords. Keep the bucket private.

## WhatsApp: messages that go out by themselves

Without this, **Send** and **Remind** open WhatsApp with the message written, for free. Connected to Meta's WhatsApp Cloud API, the app also:

- sends a quotation or bill with its PDF, when you press **Send on WhatsApp**
- tells the customer when a job is confirmed, being made, ready or delivered
- tells you when a board or sunmica is low

**What it costs:** Meta charges for each of these messages, as the business starts them. The 1,000 free messages a month are only for answers within 24 hours after a customer wrote. Look at Meta's price list for India before you start, and see the real amount in WhatsApp Manager.

**To connect it**

1. Take a phone number that isn't in use on WhatsApp or the WhatsApp Business app. The number you chat from can't be used for both this way.
2. On developers.facebook.com, make an app of the type **Business** and add **WhatsApp** to it, with your business account. Add the number there, and copy its **Phone number ID**. That isn't the phone number itself.
3. In Meta's Business settings, under **System users**, make one, give it the app and the WhatsApp account, and make a token with the permission `whatsapp_business_messaging` that doesn't expire. The token on the first page at Meta only works for a day.
4. In WhatsApp Manager, add a payment method.
5. Make the four texts listed under **My company → WhatsApp** as message templates, with the same names and texts, category **Utility** and language **English**. Wait until Meta has approved them. This can take a day.
6. Put `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_ID` in `.env`, and in Vercel under **Environment Variables**. Restart the app, or deploy again. Never put the token anywhere else.
7. Under **My company → WhatsApp**, enter your own number, press **Send me a test**, and then switch on what should go out.

**To see what arrived**, for an app on Vercel: add `WHATSAPP_APP_SECRET`, from the app's basic settings at Meta. The WhatsApp tab then shows the two values to enter at Meta. After that, messages are marked as arrived or read, and answers of customers are listed there too. Nobody is alerted to an answer, and the app can't reply, so the texts ask customers to call. Without this, "Sent" only means that WhatsApp took the message.

**Good to know**

- Nothing goes out by itself until you switch it on. Each stage of a job is told once, and only when a job moves forward from then on. A job that isn't ordered is never told.
- In a job on the Work screen, **Tell the customer on WhatsApp** can be taken off for that one time. Customers have to agree to such messages. For those who don't, take off the tick at the customer.
- If a message fails, the job, bill or payment is saved all the same. The Work screen shows **Customer not told**, and the WhatsApp tab says why and can try again.
- Low stock is one message for everything that became low. It comes again only after the stock was filled up. Hardware and edge band aren't counted in stock, so there are no alerts for them.
- A new account at Meta may only write to a limited number of people a day.
- With the token in it, a copy of the app writes to real customers too. Leave it out when you try things.

The texts are in `packages/core/src/whatsapp.ts`. If one is changed, Meta has to approve it again.

## Errors in the app

When something in the app itself breaks, it is kept under **My company → Errors in the app**, for the owner. To also get a message, put the address of a channel in `ERROR_WEBHOOK_URL`, in `.env` and in Vercel. **Send a test message** tries it.

- **Slack:** make an app with **Incoming Webhooks** and copy the address for a channel.
- **Google Chat:** in a space, **Apps & integrations → Webhooks**. This needs a Google Workspace account.
- **Discord:** channel settings, **Integrations → Webhooks**.

A report has the kind of error, the screen and the lines of code. Names, phone numbers, amounts and what was typed are left out. The same error is told once a day at most. Whoever has the address can write in the channel, so keep it as secret as a password.

## Vercel

Do the Supabase steps first and make the owner's login from your computer, as nobody can do that over the internet.

1. On vercel.com, import this GitHub repository. Leave the build settings as they are: they come from `vercel.json`.
2. Under **Environment Variables**, add `DATABASE_URL` with the same address as in `.env`. Add the values for R2, WhatsApp, `CRON_SECRET` and `ERROR_WEBHOOK_URL` too if you use them.
3. Deploy, and open the address Vercel shows. Every push to `main` updates it.

`pnpm build:vercel` makes what Vercel hosts, in `.vercel/output`: the web app as files, and the server as one function in Mumbai. Sheets are laid out in the browser. The server only does so to check the amounts when a quotation or bill is saved. Vercel's free plan is only for non-commercial use.

## Build progress

- [x] a. Core types, product formulas, tests
- [x] b. Sheet optimizer
- [x] c. Costing and GST
- [x] d. Design tokens and app layout
- [x] e. Web screens and printing
  - [x] Setup
  - [x] Job
  - [x] Cut list
  - [x] Sheet layout
  - [x] Quotation
  - [x] Printing
- [x] f. Demo polish: step bar, summary bar, product sketches, simpler cut list, colours
- [x] g. Quick quote: job materials, product cards, size buttons, remembered choices
- [x] h. Client changes: units, custom units by dragging, 3D, sunmica, materials per part, drawings on the quotation
- [x] i. Server with logins, My company, products list, stickers, saved bills and quotations
- [x] j. Postgres for Supabase, and hosting on Vercel
- [x] k. User IDs and rights for staff
- [x] l. Empty start, payments, stock and offcuts, reports, PDFs of bills
- [x] m. Backups online every day, reports of errors, installer for Windows
- [x] n. Work screen, Find, WhatsApp messages, UPI code and activity list
- [x] o. Purchase list, guided setup and import from Excel
- [x] p. Low stock, and WhatsApp messages by themselves

## Getting around

- The step bar at the top goes through Job, Cut list, Sheets and Quotation.
- The summary bar at the bottom of those screens shows products, panels, sheets and the total with GST. The total uses the pricing chosen on the Quotation screen. The figures fade for a moment while a change is worked out, and the bar says why if there is no total.

## Home screen

The app opens here, except for staff who only look after the products. Everyone sees only the parts their rights allow.

- **Billed this month**, next to the five months before, for the owner, once there is a bill. Bills count with GST and by their date. Cancelled bills are left out.
- **Work in hand:** how many jobs are at each stage of the Work screen.
- **Needs attention:** jobs that are late or promised soon, quotations without an answer, bills that aren't fully paid after 15 days, and boards and sunmica below their alert level.
- **Last worked on** opens a job again with one tap.

The job that is open stays in the menu, under the other screens. Its four steps are at the top of its own screens.

## Setup screen

For the owner, so staff don't see it. It has the materials, prices, rules and the common sizes offered on the Job screen. In the code it is `settings`.

Changes are saved as you type, for everyone. The starting list has common sheets and fittings without prices. Delete what isn't used. An entry that isn't valid shows an error, and the last good value stays in use.

**Measurement unit:** mm, cm, inches or feet and inches. It changes how sizes are typed and shown everywhere, also in jobs already made. Inches can be typed as `47.25` or `47 1/4`, feet as `4' 6"`. Thicknesses of boards, sunmica and edge band stay in mm.

**Edge bands** have a name, colour or finish, thickness and price per metre. **Sunmica** has a name, colour, thickness, sheet size and price per sheet.

At least one sheet material, edge band, hinge, handle and hanging rod must remain, because the product templates need them.

## Job screen

A quote takes a few taps: type a name and phone number, tap a product or one of its widths, then **Show quotation**.

- **Customer:** name, phone, state, GSTIN and address are all there from the start, and are saved as you type. Only the name is needed. Earlier customers are listed to pick, and the name field searches them by name or phone. A complete GSTIN fills in the state. What was left out is asked on the Quotation screen, when a bill needs it. Until the state is known, GST is worked out as for your own state.
- **Materials** are chosen once for the job. A product uses them unless **More options → Use different materials** is on.
- **Add product** shows a card for each type. Tap the picture for the sizes used last, or a width below it to start with that width.
- **Sunmica** can go on the shutters, carcass and back: none, one side, or both sides with the same or different sunmica. **Same sunmica on all panels** copies the shutters' choice.
- **Front or 3D:** the 3D view of a product can be turned by dragging, and its doors and drawers opened. Pointing at a part shows its name and size. All drawings come from `productModel`, the same places the cut list is made from.
- **Shelves on the** left or right (or middle, with 3 doors) moves the shelf side of a wardrobe.
- **Change layout by dragging** turns a ready-made product into a custom unit with the same layout. Its cut list can differ by a few mm.
- **Sizes** are buttons, from the common sizes in Setup. **Custom** shows a field to type in, and so does clicking a size on the sketch. The sketch is a front view, not a drawing to cut from.
- **Price:** each product shows its price before GST, for its whole quantity. Whole sheets are shared between the products, so changing one can change the price of another.
- **New products and jobs copy the last ones:** the materials, and the sizes and options of that product type. Quantities and cut list edits are not copied.
- Jobs and products are numbered by themselves (JOB-001, Wardrobe 1). The pencil changes a name or number.
- **New job** starts one. **Open a job** finds the jobs of everyone, by number, by customer or by scanning a job sticker.
- **From the products list**, below the four types, adds a standard product by name, code or scan. Its price stays fixed until the unit itself is changed.
- If two people change the same job at once, the second is told so and can load the latest. Nothing is overwritten silently.

**Custom unit:** drag shelves, partitions, drawers, a hanging rod, and hinged or sliding doors into the front view (`pages/job/builder`). Or tap a part, then tap its place. Shelves and partitions can be dragged, or moved with the arrow keys and taken out with Delete. Selecting an opening shows its exact sizes, number of drawers and doors, and what the door covers. Panels, joints and hardware follow from the layout (`packages/core/src/custom`), and a layout that can't be made is refused with the reason.

**Wide backs:** a back that is too big for one sheet is cut in equal pieces, for example 2 pieces for an 1800 wide wardrobe. The cut list calls it "Back (2 pieces)". The product formulas give one piece, so `splitBack.ts` does this as a panel edit. A back edited by hand is left as typed.

A job keeps its own copy of the settings, so changing a price doesn't alter a quote you have already made. When Setup has changed, a notice on the job offers to update it. If something the job uses was deleted, the job asks for a new choice.

The Enter key goes to the next field, and number fields select their value, ready to type over.

## Cut list screen

- The list is read-only until **Edit mode** is on. That shows Add panel and Adjust sizes too.
- **Click a row** in Edit mode to edit the panel. With the keyboard, press Tab to reach a panel's name, then Enter.
- **The small drawing** in each row shows the banded edges, with the length left to right. In the code, top is `l1`, bottom `l2`, left `w1` and right `w2`.
- **Editing a panel** changes its board, sunmica on each side, edge band, grain, name, size or quantity, and shows in 3D which part it is. **List each piece separately** lets, for example, two doors have different materials.
- **Add panel** asks for which product and which part it is, and copies that part's size and materials. The list then shows the product and part under its name.
- **Sunmica pieces** are listed below the boards, by sunmica.
- Edits are kept with the product. They are saved as `panelEdits`, so they survive when the product changes. Edited sizes and quantities stay as typed, and the Job screen says so. Edits can be undone and deleted parts put back.
- **Adjust sizes** adds or subtracts mm on every panel of that material, hand-added ones too. The original sizes are kept, so setting it back to 0 undoes it.
- `orderToCut(order)` gives the panels with the adjustments included. The optimizer and costing must be given its result, not the order itself.

## Sheet layout screen

- The optimizer runs in a Web Worker (`workers/optimizer.worker.ts`), so the screen stays usable. `SheetLayoutProvider` runs it once for all screens, and starts again if the job changes.
- Panels are drawn to scale with their cut sizes. Each product has its own colour, hatched boxes are usable offcuts and grey is waste. Hand-added panels, and products after the eighth, share one grey.
- **Where it is used:** point at a piece, or tap it, to see it marked in 3D in its product. Pointing at the sheet itself marks everything cut from it. Identical pieces are matched in the order in which they are cut.
- Sunmica has its own sheets and tabs.
- One material is shown at a time, on tabs. Printing prints what is shown, so choose **Show all** to print every material.
- Panels that don't fit on a sheet are listed at the top. Nothing is laid out while the job has problems.

## Purchase list

**Purchase list** on the Sheet layout screen shows what to buy for the job, to print or to send to a shop on WhatsApp.

- **Sheets** of board and sunmica: what the job needs, less what is in stock. Offcuts chosen for the job are counted. Once the job is marked as cut, its sheets are left out.
- **Edge band** in whole metres, as measured on the panels. Nothing is added for trimming.
- **Hardware**: everything the job needs, with the lengths of rods. Hardware and edge band aren't counted in stock, so take out what is there already.
- Stock isn't kept aside for a job. If two jobs need the same sheets, both lists count on them.
- The message and the printout have no customer and no prices. People with the Cut list and sheets right can open the list.

It is worked out in `purchase.ts`, from the same layout and hardware as the price.

## Quotation screen

- The cost breakdown is for the business and is never printed. Only the quotation or bill is.
- Each product has a small front view on the quotation and bill.
- A bill needs the customer's state, and asks for it if it is missing. The address can be left out.
- The choice of quotation or bill, and of cost or sq.ft. pricing, is remembered by the browser.
- **Save and print** or **Save quotation** keeps the document under Billing, and only then does it get a number.
- There is no price while a panel doesn't fit on a sheet, as its board would be missing from the cost. Items priced at ₹0 give a warning.
- `format.ts` has the rupee format and the total in words, with tests in `apps/web/test`.

## Printing

**Print or save PDF** opens the browser's print window. The app is laid out for A4 upright. Page numbers appear in Chrome and Edge 131 or newer. Turn off the browser's own headers and footers in that window for a cleaner page.

## Billing screen

Every saved bill, quotation and payment, to find by number, customer, phone or job, and to open and print again.

- **A bill never changes** once it is saved, also when the job, customer, prices or company details do. A wrong bill is cancelled with a reason and stays in the list, so no number is missing. Then the job can get a new bill.
- **A quotation** can be saved again after changes. It keeps its number and becomes revision 2, 3 and so on. Earlier revisions can still be opened.
- The server works out every amount again when it saves, and gives the number: `SFI/26-27/0001`, starting again each April by the date in India.
- Bills from the time when the app was a demo keep their DEMO mark, and are hidden unless you ask for them. They don't count anywhere.

**Payments** belong to a job, so an advance can be taken before there is a bill. It is taken off when the bill is made, and printed on it.

- **Record payment** is on every bill, under Dues and under Payments. **Record advance** is on a saved quotation. It asks for the amount, date, way (cash, UPI, bank transfer or cheque) and a note.
- **Dues** lists who still has to pay, how much and since when, the oldest first. Below it are advances for jobs without a bill, and what was paid too much.
- Each payment has a receipt to print, numbered `REC/26-27/0001`. Money given back is numbered `RET/26-27/0001`.
- Nobody can record more than what is still to be paid on a bill, or give back more than was received.
- A payment never changes. Only the owner can cancel one, with a reason, and it stays in the list.
- Cancelling a bill keeps the payments with the job, for its next bill.

**Download PDF** gives any bill or quotation as a PDF with the same figures. Quotations show a drawing of each product and bills don't, on screen and in the PDF. Its font has English and Hindi. Other Indian scripts show as empty boxes there, while **Print or save PDF** shows them all.

**Send** on a bill or quotation, and **Remind** under Dues, write a message to the customer and open WhatsApp with it. Change it first if you like. Nothing goes out before you press send in WhatsApp. The PDF has to be attached there, or use **Share the PDF** on devices that can. This is free and needs no account besides WhatsApp. If WhatsApp is connected, **Send** sends it with the PDF straight away, and **Write it myself** still does it this way.

**Show UPI code** on a bill that isn't paid shows a QR code with the exact amount, for the customer to scan. It needs a UPI ID under My company. The app isn't told when it is paid, so record the payment as usual.

## Work screen

Every job in one place, by how far it is: Enquiry, Quoted, Confirmed, Being made, Ready. Delivered jobs and those that were not ordered are under **Finished**.

- **Jobs move on by themselves:** with a quotation, with a bill or payment, and with **Mark as cut**. The button on a card moves it one further by hand. A job can't go back to before what was already done.
- Click a card for the date it was promised, a note for the others, or a message to the customer.
- A job that is late or due within 3 days is marked, and so is a quotation without an answer for 3 days.
- Staff with the right for jobs, cutting, quotations or bills see it. There are no prices, and those who only cut see no phone numbers.

It changes nothing in the job itself, its cut list or its prices.

## Customers screen

Every customer with phone, address, number of jobs and, with the Payments right, what is still due. **Find** looks through names, phone numbers, addresses and GSTINs.

- Click a name for all their details, jobs, quotations and bills. **New job** there starts a job for that customer.
- **New customer** adds one without a job. It says so if the phone number belongs to someone already.
- Editing a customer changes nothing in bills and quotations that were made already. A customer with jobs can't be deleted here.
- People with the Jobs, Quotations or Bills right see this screen.

## Guided setup

A new business starts here, right after the owner's login is made: company, bills, boards, hardware, labour, and a last step that shows what is still missing.

- The steps have the same fields as **My company** and **Setup**, and are saved as you type. You can leave at any time.
- **Finish setup** stands at the top of the menu until everything that a quotation and a bill need is there. After that, **Guided setup** on the Setup screen opens it again.
- A labour rate or margin of 0 is only pointed out, as it can be meant that way.

What counts as missing is worked out in `setupGuide.ts`.

## Import from Excel

For the owner, on the Setup screen, under **My company → Products** and in the guided setup. It fills boards, sunmica, edge band, hardware, customers and products.

1. **Download the Excel file.** It has a sheet for each list, with what you have now. Change prices in it and add rows. Leave the headings as they are.
2. **Choose the file.** The app shows what is new, what changes and which rows can't be used, with the reason. Nothing is saved yet.
3. **Import.** All of it is saved together, or nothing.

- An empty cell leaves things as they are, and a row that you take out deletes nothing.
- Jobs, quotations and bills that were made already keep their prices.
- The size of a product and the type of hardware are changed in the app, not in Excel. Custom units are made in a job.
- Only `.xlsx` files, with up to 2000 rows in each sheet.

The rules are in `excelLists.ts`. The file never leaves the browser; only the checked lists are sent to the server.

## Find

**Find** in the menu, or Ctrl K anywhere, looks through jobs, customers, phone numbers, bills, quotations and screens.

## Stock screen

- **Sheets:** how many boards and sunmica sheets there are. Enter what you buy, and correct the number after counting.
- **Offcuts:** leftovers that are big enough to keep, by the size in Setup. Add those you already have by hand.
- **Mark as cut** on the Sheet layout screen takes the sheets of a job out of stock and adds its usable offcuts. **Not cut after all** puts everything back, as long as none of those offcuts has been used for another job.
- The Sheet layout screen shows what is short, and offers the offcuts that fit the job. The chosen ones are filled first. The price for the customer doesn't change, as it always counts whole sheets.
- If more is cut than there was, the number goes below 0 and asks to be counted.
- **Alert** is where the owner sets, for each board and sunmica, from when on it is low. With fewer sheets than that, it is marked **Low** and listed at the top as time to buy. The owner can also get a WhatsApp message.

## Reports screen

Only for the owner: sales, GST, money received, dues, profit and sheets used, for a month, a financial year or any dates. **Download GST list** gives a CSV file for the accountant, with one line for each bill. Profit is the price before GST less what the job cost by the rates in Setup when the job was made. It doesn't know about rent, salaries or other costs.

## My company screen

- **Company details:** address, GSTIN (its check digit is verified), bank details, terms, HSN code and how numbers start. A business that already made bills this year enters its next number.
- **Users:** only the owner can add people here. Staff get a user ID, such as `SFI-4827`, and log in with that and a password. The owner ticks what each of them can do, and only those screens are there for them:

  | Right | Opens |
  |---|---|
  | Jobs | The Job screen: make and change jobs and customers |
  | Cut list and sheets | See, change and print them, and mark jobs as cut, without prices or the customer's phone and address |
  | Quotations | Make, open and print quotations |
  | Bills | Make, open and print bills |
  | Cancel bills | Open bills and cancel them |
  | Payments | Open bills, record payments and see who still has to pay |
  | Stock | Enter sheets bought, correct the count and look after offcuts |
  | Products and stickers | See the products list, and print stickers of products and jobs |

  Everyone sees all jobs, for the parts they have. Costs, margin, Setup, company details, users, backups and changes to the products list are always only for the owner. The server checks every right itself and doesn't send staff the rates at all. A right that is taken away stops working at once. Someone who leaves can be switched off, or deleted for good. Their name stays on the jobs and bills they made.
- **Activity:** who did what and when: bills, payments, cancellations, stock, users and settings. It starts from the day this version is installed. Work on the same job is listed once a day. Only the owner sees it.
- **Products:** standard products with a code, size and price. Add them here, or from a job with **More options → Save to the products list**. Staff with the right for jobs can add them to a job.

Everyone changes their own password by clicking their name in the menu.

## Stickers

**Stickers** on the Job screen makes one for each finished unit, with customer, job number, size and barcode. **Print stickers** under My company → Products makes them for standard products, with the price including GST. They fit A4 sheets with 10 stickers of 99.1 × 57 mm, and label printers with 100 × 50 or 75 × 50 mm labels. The barcodes are Code 128.

## Styling

Plain CSS, all under `apps/web/src`.

- `styles/tokens.css` holds every colour, size, space and shadow. Change it to restyle the whole app, including the printouts. The palette is the green of the logo with light neutrals.
- `styles/base.css` has the reset, typography and layout helpers, and `styles/print.css` the shared print rules.
- The font is Geist (SIL Open Font License), from `@fontsource-variable/geist`. It comes with the app, so it looks the same on every computer. Hindi uses a font of the computer.
- Each component has its own `.css` file beside it, with BEM-style class names.
- The Style guide page shows the shared components together. It appears with `pnpm dev` only, not in the client build.
- The logo is traced from the client's image into `packages/core/src/logo.ts`, so it is sharp at any size on screen and in PDFs. The login, quotations, bills and receipts show it with the tagline, and the menu without. `apps/web/public` has the icons for the browser tab and the home screen.
- The sidebar becomes a top bar at 960px and below. CSS variables don't work in media queries, so that width is written in both `Sidebar.css` and `AppLayout.css`.

## Sheet optimizer

`optimize(panels, settings)` lays the cut sizes out on sheets, one material at a time. Every layout can be cut with straight edge-to-edge cuts, as on a panel saw. It tries a fixed set of packing rules, then up to 2,000 seeded shuffles, and keeps the layout with the fewest sheets, then the largest single offcut. If the panel area alone doesn't rule out fewer sheets, it then takes the emptiest sheet away and works its panels into the others, up to 6,000 tries. Large jobs get fewer tries. It is a heuristic, so it doesn't prove that no better layout exists. The same input always gives the same result.

Wastage is everything on the sheet that isn't a panel, so it includes the usable offcuts, which are also reported on their own.

## Costing and GST

- `calculateCost` adds up whole sheets, edge band, hardware and labour, then puts the margin on top.
- `quotationAmounts` turns an order into bill lines, one per product, with GST and rounding to the rupee.
- **Cost pricing** shares the job's price between the products. Sheet cost is shared by the board area each product uses.
- **Sq.ft. pricing** charges front area × the product's rate. Hand-added panels and hardware are charged on a separate line, at cost plus margin.

## Assumptions to confirm with the client

- Overall depth includes the shutter.
- Top and bottom sit between the sides. The TV unit top sits over the sides and doors.
- A wardrobe has 2 doors up to 1300 mm wide, 3 up to 1950 and 4 above, so that none is wider than 650 mm (`wardrobeDoors.ts`). Another number can be chosen, and then stays. 2 and 4 doors have a hanging bay and a shelf bay. 3 doors have two hanging bays and a shelf bay, all the same width.
- Kitchen height leaves out the legs and countertop.
- The kitchen cabinet has two top rails, not a full top.
- Each door has the same gap on all sides, and door sizes round down to whole mm.
- Doors are banded on all four edges and carcass parts on the front edge. The TV unit top is also banded at both ends.
- Grain is vertical on wardrobe and kitchen doors, and horizontal on TV unit doors. It can be changed for each panel.
- Sheet grain runs along the 2440 mm side. Panels turn on the sheet only if they have no grain. Shelves count as having none, so their grain may run front to back. This can be turned off in Setup, for example for wood-grain finishes.
- The sheet edge trim includes the blade's own width.
- Whole sheets are charged, even if part of the last one is left over.
- Edge band is charged by finished length, with nothing added for trimming waste.
- Front area is width × height, rounded to 0.01 sq.ft. for each unit. Labour per sq.ft. uses the same area.
- CGST and SGST are each worked out at half the GST rate and rounded to the paisa, so they are always equal.
- Union territories without their own legislature are billed with SGST, not UTGST.
- Bills are rounded to the nearest rupee, shown as a round-off line.
- A back wider than a sheet is cut in equal pieces that meet edge to edge, with nothing added for a joint or a support behind it.
- The hanging rod is the full width of its bay and is priced per metre.

- Sunmica is charged by whole sheets. Its pieces are cut 5 mm larger than the board to trim, and its thickness counts in the thickness of the panel, so the inside sizes get slightly smaller. That can be turned off in Setup.
- Drawer boxes have sides, front and back in the carcass board and a 6 mm bottom in a groove, with 13 mm on each side for the channel. The client still has to confirm this.
- Sliding doors overlap by 30 mm and run in front of the shelves and partitions. Drawers behind doors have their own front, inside the unit.
- A panel added by hand for a product is part of that product's price in cost pricing.
- Staff who had a login before there were rights keep that login name and can do everything staff could, until the owner changes their ticks.
- A bill shows who made it, and who cancelled it and why.
- One job has one valid bill at a time.
- One HSN code is used for everything on a bill.

## Starting values

They are in `packages/core/src/startSettings.ts`. Prices, labour and margin start at 0, for the owner to enter. The cutting rules, hinge rule, sheet size and GST start with common values. **Check them on the Setup screen before the first real job.** The made-up prices in `sampleSettings.ts` are only for the tests.

| Group | Values |
|---|---|
| Drawers | 13 mm at each side, 40 mm lower than the front, 10 mm at the rear, depths in steps of 50, groove 6 mm |
| Sliding doors | Overlap 30, 40 mm lower than the opening, 80 mm of depth for the track |
| Cutting | Kerf 4, sheet edge trim 10, smallest usable offcut 300 × 300 mm, shelves may turn |
| Fitting | Door gap 3, shelf clearance 1, shelf setback 20 mm |
| Back panel | Groove method, 8 deep, 18 from the rear, 2 mm clearance |
| Carcass | Plinth 75, kitchen rail 100 mm |
| Hinges per door | 2 up to 900 mm, 3 up to 1600, 4 up to 2100, 5 above |
| Common sizes | Widths, heights and depths of each product (mm) |
| GST | 18% |
