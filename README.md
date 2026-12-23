# SquareFoot Innovations: cut list, optimizer and billing

Phase 1 is a web demo, `apps/web`. All its screens work, and the cut list, sheet layouts and quotation or bill print on A4. The calculation library, `packages/core`, has data types, sample settings, panel and hardware formulas for three ready-made products and custom units, sunmica, cut sizes, the sheet optimizer, and costing with GST.

## Setup

Needs Node 22 or newer and pnpm 10.

```bash
pnpm install
pnpm dev        # web app at http://localhost:5173
pnpm test
pnpm typecheck
pnpm build      # client build in apps/web/dist
```

`packages/core` is plain TypeScript with no React or browser code, so that Electron and React Native can use it later. Lengths are whole mm, money is whole paise, and edge band and sunmica thickness is whole microns. Sizes are shown in the unit chosen in Setup but always kept in mm.

The 3D view uses [three](https://threejs.org). It is loaded only when a 3D view is shown, and is part of the build, so it works without internet.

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
- [x] h. Client changes: units, custom units by dragging, 3D, sunmica, materials per part, drawings on the bill

## Getting around

- The step bar at the top goes through Job, Cut list, Sheets and Quotation.
- The summary bar at the bottom of those screens shows products, panels, sheets and the total with GST. The total uses the pricing chosen on the Quotation screen. The figures fade for a moment while a change is worked out, and the bar says why if there is no total.

## Setup screen

For the owner, so it sits apart from the steps of a job, at the bottom of the sidebar. It has the materials, prices, rules, company details and the common sizes offered on the Job screen. In the code it is `settings`.

Changes are saved as you type, in this browser only (`localStorage`). Another browser or computer starts with the samples, and so does this one after **Reset to samples** or clearing site data. An entry that isn't valid shows an error, and the last good value stays in use.

**Measurement unit:** mm, cm, inches or feet and inches. It changes how sizes are typed and shown everywhere, also in jobs already made. Inches can be typed as `47.25` or `47 1/4`, feet as `4' 6"`. Thicknesses of boards, sunmica and edge band stay in mm.

**Edge bands** have a name, colour or finish, thickness and price per metre. **Sunmica** has a name, colour, thickness, sheet size and price per sheet.

At least one sheet material, edge band, hinge, handle and hanging rod must remain, because the product templates need them.

## Job screen

A quote takes a few taps: type a name and phone number, tap a product or one of its widths, then **Show quotation**.

- **Customer:** a name and phone number are enough. They are saved as you type. Earlier customers are listed below, and the name field searches them by name or phone. The address and state are asked on the Quotation screen, when a bill needs them. Until the state is known, GST is worked out as for your own state.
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
- **New job** keeps the job you had under **Earlier jobs**, up to 50 of them in this browser. Orders saved for the whole business come in phase 3.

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

## Quotation screen

- The cost breakdown is for the business and is never printed. Only the quotation or bill is.
- Each product has a small front view on the quotation and bill.
- A bill needs the customer's state, and asks for it if it is missing. The address can be left out.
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

## Sample values to replace

Change these on the Setup screen. The starting values are in `packages/core/src/sampleSettings.ts`.

| Group | Values |
|---|---|
| Materials | Names, colours, sheet sizes and prices |
| Edge band | 0.8 mm and 2 mm, with prices |
| Sunmica | 0.8 mm at ₹850 and 1 mm at ₹1,650 a sheet, 5 mm to trim |
| Hardware | Hinge, handle, channel, hanging rod and sliding door fitting prices |
| Drawers | 13 mm at each side, 40 mm lower than the front, 10 mm at the rear, depths in steps of 50, groove 6 mm |
| Sliding doors | Overlap 30, 40 mm lower than the opening, 80 mm of depth for the track |
| Cutting | Kerf 4, sheet edge trim 10, smallest usable offcut 300 × 300 mm, shelves may turn |
| Fitting | Door gap 3, shelf clearance 1, shelf setback 20 mm |
| Back panel | Groove method, 8 deep, 18 from the rear, 2 mm clearance |
| Carcass | Plinth 75, kitchen rail 100 mm |
| Hinges per door | 2 up to 900 mm, 3 up to 1600, 4 up to 2100, 5 above |
| Common sizes | Widths, heights and depths of each product (mm) |
| Business | Labour ₹150 per sq.ft., margin 20% on cost, GST 18% |
| Company | Demo address in Pune, demo GSTIN, state (Maharashtra, 27) |
