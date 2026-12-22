# SquareFoot Innovations: cut list, optimizer and billing

Phase 1 is a web demo, `apps/web`. All its screens work, and the cut list, sheet layouts and quotation or bill print on A4. The calculation library, `packages/core`, has data types, sample settings, panel and hardware formulas for three products, cut sizes, the sheet optimizer, and costing with GST.

## Setup

Needs Node 22 or newer and pnpm 10.

```bash
pnpm install
pnpm dev        # web app at http://localhost:5173
pnpm test
pnpm typecheck
pnpm build      # client build in apps/web/dist
```

`packages/core` is plain TypeScript with no React or browser code, so that Electron and React Native can use it later. Lengths are whole mm, money is whole paise, and edge band thickness is whole microns.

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

## Getting around

- The step bar at the top goes through Job, Cut list, Sheets and Quotation.
- The summary bar at the bottom of those screens shows products, panels, sheets and the total with GST. The total uses the pricing chosen on the Quotation screen. The figures fade for a moment while a change is worked out, and the bar says why if there is no total.

## Setup screen

For the owner, so it sits apart from the steps of a job, at the bottom of the sidebar. It has the materials, prices, rules, company details and the common sizes offered on the Job screen. In the code it is `settings`.

Changes are saved as you type, in this browser only (`localStorage`). Another browser or computer starts with the samples, and so does this one after **Reset to samples** or clearing site data. An entry that isn't valid shows an error, and the last good value stays in use.

At least one sheet material, edge band, hinge, handle and hanging rod must remain, because the product templates need them.

## Job screen

A quote takes a few taps: type a name and phone number, tap a product or one of its widths, then **Show quotation**.

- **Customer:** a name and phone number are enough. They are saved as you type. Earlier customers are listed below, and the name field searches them by name or phone. The address and state are asked on the Quotation screen, when a bill needs them. Until the state is known, GST is worked out as for your own state.
- **Materials** are chosen once for the job. A product uses them unless **More options → Use different materials** is on.
- **Add product** shows a card for each type. Tap the picture for the sizes used last, or a width below it to start with that width.
- **Sizes** are buttons, from the common sizes in Setup. **Custom** shows a field to type in, and so does clicking a size on the sketch. The sketch is a front view, not a drawing to cut from.
- **Price:** each product shows its price before GST, for its whole quantity. Whole sheets are shared between the products, so changing one can change the price of another.
- **New products and jobs copy the last ones:** the materials, and the sizes and options of that product type. Quantities and cut list edits are not copied.
- Jobs and products are numbered by themselves (JOB-001, Wardrobe 1). The pencil changes a name or number.
- **New job** keeps the job you had under **Earlier jobs**, up to 50 of them in this browser. Orders saved for the whole business come in phase 3.

**Wide backs:** a back that is too big for one sheet is cut in equal pieces, for example 2 pieces for an 1800 wide wardrobe. The cut list calls it "Back (2 pieces)". The product formulas give one piece, so `splitBack.ts` does this as a panel edit. A back edited by hand is left as typed.

A job keeps its own copy of the settings, so changing a price doesn't alter a quote you have already made. When Setup has changed, a notice on the job offers to update it. If something the job uses was deleted, the job asks for a new choice.

The Enter key goes to the next field, and number fields select their value, ready to type over.

## Cut list screen

- The list is read-only until **Edit mode** is on. That shows Add panel and Adjust sizes too.
- **Click a row** in Edit mode to edit the panel. With the keyboard, press Tab to reach a panel's name, then Enter.
- **The small drawing** in each row shows the banded edges, with the length left to right. In the code, top is `l1`, bottom `l2`, left `w1` and right `w2`.
- **Editing a panel** changes its name, size, quantity, grain or edge band. Edits to a product's panel are kept with the product as `panelEdits`, so they survive when the product changes. Edited sizes and quantities stay as typed, and the Job screen says so. Edits can be undone and deleted parts put back.
- **Adjust sizes** adds or subtracts mm on every panel of that material, hand-added ones too. The original sizes are kept, so setting it back to 0 undoes it.
- `orderToCut(order)` gives the panels with the adjustments included. The optimizer and costing must be given its result, not the order itself.

## Sheet layout screen

- The optimizer runs in a Web Worker (`workers/optimizer.worker.ts`), so the screen stays usable. `SheetLayoutProvider` runs it once for all screens, and starts again if the job changes.
- Panels are drawn to scale with their cut sizes. Each product has its own colour, hatched boxes are usable offcuts and grey is waste. Hand-added panels, and products after the eighth, share one grey.
- One material is shown at a time, on tabs. Printing prints what is shown, so choose **Show all** to print every material.
- Panels that don't fit on a sheet are listed at the top. Nothing is laid out while the job has problems.

## Quotation screen

- The cost breakdown is for the business and is never printed. Only the quotation or bill is.
- A bill needs the customer's state, and asks for it if it is missing. The address can be left out.
- The choice of quotation or bill, and of cost or sq.ft. pricing, is saved in the browser with the job.
- There is no price while a panel doesn't fit on a sheet, as its board would be missing from the cost. Items priced at ₹0 give a warning.
- The bill's number is the job number and its date is today's. It has no HSN codes, terms or bank details yet.
- `format.ts` has the rupee format and the total in words, with tests in `apps/web/test`.

## Smart check (on the `smart-check` branch)

A trial screen for the owner, in the sidebar. It shows costs, so don't show it to customers.

- **Save a sheet:** tries sizes up to 100 mm smaller (30 mm in depth, so that hangers still fit), one side at a time, and offers the smallest change that needs fewer sheets. For example, a 1230 wide wardrobe at 1220.
- **Offer one more product:** compares the cost of a product made with this job with the cost of making it on its own.
- **Larger for the same sheets:** sizes up to 200 mm larger that need no more sheets.
- **Will it last?** appears only if a door or shelf may sag: hinged doors over 650 mm wide (750 mm if no more than 900 high) and shelves over 900 mm. These are rules of thumb, in `BUILD_LIMITS`. Ideas never go over them.
- **Will it go in?** checks the ceiling and the lift. A cabinet that is put together on the floor needs the diagonal of its side, plus 10 mm, to be tilted up. Parts may lean in the lift, with 50 mm kept free. It doesn't check the lift door, stairs or turning a corner.

Every figure comes from a real layout and the normal costing, so applying an idea gives exactly the cost shown. Ideas can't be added together, as each one changes the others. Only the first 12 products of a job are tried in other sizes. Kitchen base heights and depths are left alone, as they follow the worktop.

**To drop it,** don't merge the branch. Jobs are saved in the same way as on `main`, so they open there as usual. The site measurements have their own `localStorage` key, `squarefoot.smart.v1`. The code is in `packages/core/src/smart` and `apps/web/src/smart`. Outside those folders it adds only the page in `routes.ts`, the exports in `packages/core/src/index.ts` and a green style for notices.

## Printing

**Print or save PDF** opens the browser's print window. The app is laid out for A4 upright. Page numbers appear in Chrome and Edge 131 or newer. Turn off the browser's own headers and footers in that window for a cleaner page.

## Online demo

The client build is a folder of plain files, set up for Cloudflare's free `workers.dev` hosting in `apps/web/wrangler.jsonc`. Nothing goes online until you run this, which tests, builds and uploads:

```bash
pnpm publish-demo
```

The first time, it opens the browser to sign in to Cloudflare. At the end it prints the address, `https://cutlist-demo.<your-subdomain>.workers.dev`. Run it again to update the demo. Pushing to GitHub doesn't change it.

- **Anyone with the link can open it.** Search engines are told to leave it out. To let in only the people you choose, turn on Cloudflare Access for the Worker in the Cloudflare dashboard.
- **Each visitor has their own copy.** Settings and jobs stay in their browser. You can't see theirs, and they can't see yours.
- **Starting values are public.** They are samples now, so don't put real prices or customers in `sampleSettings.ts` or `sampleJob.ts` while the demo is open to everyone.
- `apps/web/public/_headers` only allows files from the demo's own address. Add to it if the app ever loads something from another site.
- To take it down, delete the `cutlist-demo` Worker in the dashboard.

## Styling

Plain CSS, all under `apps/web/src`.

- `styles/tokens.css` holds every colour, size, space and shadow. Change it to restyle the whole app, including the printouts. The palette is deep green with warm neutrals.
- `styles/base.css` has the reset, typography and layout helpers, and `styles/print.css` the shared print rules.
- Each component has its own `.css` file beside it, with BEM-style class names.
- The Style guide page shows the shared components together. It appears with `pnpm dev` only, not in the client build.
- The logo is text for now. `components/Logo.tsx` explains how to swap in an image.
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

## Sample values to replace

Change these on the Setup screen. The starting values are in `packages/core/src/sampleSettings.ts`.

| Group | Values |
|---|---|
| Materials | Names, colours, sheet sizes and prices |
| Edge band | 0.8 mm and 2 mm, with prices |
| Hardware | Hinge, handle, channel and hanging rod prices |
| Cutting | Kerf 4, sheet edge trim 10, smallest usable offcut 300 × 300 mm, shelves may turn |
| Fitting | Door gap 3, shelf clearance 1, shelf setback 20 mm |
| Back panel | Groove method, 8 deep, 18 from the rear, 2 mm clearance |
| Carcass | Plinth 75, kitchen rail 100 mm |
| Hinges per door | 2 up to 900 mm, 3 up to 1600, 4 up to 2100, 5 above |
| Common sizes | Widths, heights and depths of each product (mm) |
| Business | Labour ₹150 per sq.ft., margin 20% on cost, GST 18% |
| Company | Demo address in Pune, demo GSTIN, state (Maharashtra, 27) |
