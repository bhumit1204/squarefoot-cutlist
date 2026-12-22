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
  - [x] Settings
  - [x] Job
  - [x] Cut list
  - [x] Sheet layout
  - [x] Quotation
  - [x] Printing
- [x] f. Demo polish: step bar, summary bar, product sketches, simpler cut list, colours

## Getting around

- The step bar at the top goes through Job, Cut list, Sheets and Quotation.
- The summary bar at the bottom of those screens shows products, panels, sheets and the total with GST. The total uses the pricing chosen on the Quotation screen. The figures fade for a moment while a change is worked out, and the bar says why if there is no total.

## Settings screen

Changes are saved as you type, in this browser only (`localStorage`). Another browser or computer starts with the samples, and so does this one after **Reset to samples** or clearing site data. An entry that isn't valid shows an error, and the last good value stays in use.

At least one sheet material, edge band, hinge, handle and hanging rod must remain, because the product templates need them.

## Job screen

It opens with a sample job and three sample customers from `packages/core/src/sampleJob.ts`. One job is kept at a time, so **New job** replaces it. Saved orders come in phase 3.

A job keeps its own copy of the settings, so changing a price doesn't alter a quote you have already made. When the settings have changed, a notice on the job offers to update it. If something the job uses was deleted, the job asks for a new choice.

Each product has a front view sketch that follows its sizes. Dashed lines are shelves, partitions and the hanging rod behind the doors. It is a picture, not a drawing to cut from. Materials, edge band, hardware and the sq.ft. rate are under **More options**, which opens by itself if one of them needs a new choice.

## Cut list screen

- **Click a row** to edit the panel. With the keyboard, press Tab to reach a panel's name, then Enter.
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
- The choice of quotation or bill, and of cost or sq.ft. pricing, is saved in the browser with the job.
- There is no price while a panel doesn't fit on a sheet, as its board would be missing from the cost. Items priced at ₹0 give a warning.
- The bill's number is the job number and its date is today's. It has no HSN codes, terms or bank details yet.
- `format.ts` has the rupee format and the total in words, with tests in `apps/web/test`.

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
- Kitchen height leaves out the legs and countertop.
- The kitchen cabinet has two top rails, not a full top.
- Each door has the same gap on all sides, and door sizes round down to whole mm.
- Doors are banded on all four edges and carcass parts on the front edge. The TV unit top is also banded at both ends.
- Grain is vertical on wardrobe and kitchen doors, and horizontal on TV unit doors. It can be changed for each panel.
- Sheet grain runs along the 2440 mm side. Panels turn on the sheet only if they have no grain. Shelves count as having none, so their grain may run front to back. This can be turned off in Settings, for example for wood-grain finishes.
- The sheet edge trim includes the blade's own width.
- Whole sheets are charged, even if part of the last one is left over.
- Edge band is charged by finished length, with nothing added for trimming waste.
- Front area is width × height, rounded to 0.01 sq.ft. for each unit. Labour per sq.ft. uses the same area.
- CGST and SGST are each worked out at half the GST rate and rounded to the paisa, so they are always equal.
- Union territories without their own legislature are billed with SGST, not UTGST.
- Bills are rounded to the nearest rupee, shown as a round-off line.
- The hanging rod is the full width of its bay and is priced per metre.

## Sample values to replace

Change these on the Settings screen. The starting values are in `packages/core/src/sampleSettings.ts`.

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
| Business | Labour ₹150 per sq.ft., margin 20% on cost, GST 18% |
| Company | Demo address in Pune, demo GSTIN, state (Maharashtra, 27) |
