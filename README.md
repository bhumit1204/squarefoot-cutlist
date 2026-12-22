# SquareFoot Innovations: cut list, optimizer and billing

Phase 1 is a web demo. So far it has the calculation library, `packages/core`: data types, sample settings, panel and hardware formulas for three products, cut sizes, and the sheet optimizer.

## Setup

Needs Node 22 or newer and pnpm 10.

```bash
pnpm install
pnpm test
pnpm typecheck
```

`packages/core` is plain TypeScript with no React or browser code, so that Electron and React Native can use it later. Lengths are whole mm, money is whole paise, and edge band thickness is whole microns.

## Build progress

- [x] a. Core types, product formulas, tests
- [x] b. Sheet optimizer
- [ ] c. Costing and GST
- [ ] d. Design tokens and app layout
- [ ] e. Web screens and printing

## Sheet optimizer

`optimize(panels, settings)` lays the cut sizes out on sheets, one material at a time. Every layout can be cut with straight edge-to-edge cuts, as on a panel saw. It tries a fixed set of packing rules, then seeded shuffles, and keeps the layout with the fewest sheets, then the largest single offcut. It is a heuristic, so it doesn't prove that no better layout exists. The same input always gives the same result.

Wastage is everything on the sheet that isn't a panel, so it includes the usable offcuts, which are also reported on their own.

## Assumptions to confirm with the client

- Overall depth includes the shutter.
- Top and bottom sit between the sides. The TV unit top sits over the sides and doors.
- Kitchen height leaves out the legs and countertop.
- The kitchen cabinet has two top rails, not a full top.
- Each door has the same gap on all sides, and door sizes round down to whole mm.
- Doors are banded on all four edges and carcass parts on the front edge. The TV unit top is also banded at both ends.
- Grain is vertical on wardrobe and kitchen doors, and horizontal on TV unit doors. It can be changed for each panel.
- Sheet grain runs along the 2440 mm side. Panels turn on the sheet only if they have no grain.
- The sheet edge trim includes the blade's own width.
- The hanging rod is the full width of its bay and is priced per metre.

## Sample values to replace

All of these are in `packages/core/src/sampleSettings.ts`.

| Group | Values |
|---|---|
| Materials | Names, colours, sheet sizes and prices |
| Edge band | 0.8 mm and 2 mm, with prices |
| Hardware | Hinge, handle, channel and hanging rod prices |
| Cutting | Kerf 4, sheet edge trim 10, smallest usable offcut 300 × 300 mm |
| Fitting | Door gap 3, shelf clearance 1, shelf setback 20 mm |
| Back panel | Groove method, 8 deep, 18 from the rear, 2 mm clearance |
| Carcass | Plinth 75, kitchen rail 100 mm |
| Hinges per door | 2 up to 900 mm, 3 up to 1600, 4 up to 2100, 5 above |
| Business | Labour ₹150 per sq.ft., margin 20% on cost, GST 18% |
| Company | Address, GSTIN, state (Maharashtra, 27) |
