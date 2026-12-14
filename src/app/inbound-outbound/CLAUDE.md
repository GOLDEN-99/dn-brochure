# Inbound-Outbound Module (goods-receiving slots)

Replacement of the old IB/OB booking screens (removed 2026-11-25, nobody used them). Laid out like
`src/app/other-income/` (v2): one self-contained folder with `routes/`, a subtree per role, and
`shared/`. Backend: other-income-api `InboundOutbound/` at `${environment.oi}/inbound-outbound`.

The rule, the survey numbers behind it and what is still undecided live with the API:
`other-income-api/InboundOutbound/docs/receiving-slot-design.md` (why) and
`receiving-slot-api.md` (shapes — `shared/types/receiving.type.ts` mirrors it).

## What exists

Three roles: **purchasing** `/inbound-outbound/purchasing/po-emails` (employee gate), **warehouse** `/inbound-outbound/warehouse/board` (employee gate) and **supplier**
`/inbound-outbound/supplier` + `/inbound-outbound/supplier/booking?t=<token>` (public, no gate).

```
src/app/inbound-outbound/
├── routes/inbound-outbound.route.ts     Mounted in app.routes.ts; employee gate (same as Other Income v2)
├── warehouse/
│   ├── warehouse.routes.ts
│   ├── components/
│   │   ├── forms/walk-in-check-in-form/   Truck without a booking
│   │   └── pages/receiving-board-page/    Check-in, queue, gates — the gate-house screen
│   └── services/receiving-api.service.ts
├── purchasing/                          Employee gate: list of open POs to e-mail to suppliers (no send yet)
│   ├── purchasing.routes.ts             PURCHASING_ROUTES: `purchasing/po-emails`
│   ├── components/pages/po-email-list-page/   Filters in the URL query, one view-state union, table, PO PDF per row
│   └── services/
│       ├── po-email-api.service.ts      GET /inbound-outbound/po-emails, GET .../{compType}/{orderNumb}/document (PDF)
│       └── document-tab.service.ts      window.open + object URL for the PDF (faked in specs)
├── supplier/                            Public: no employee, no internal links
│   ├── supplier.routes.ts
│   ├── components/pages/
│   │   ├── supplier-entry-page/         Company + PO number + PO total -> session -> booking page
│   │   └── supplier-booking-page/       Pick date/window, bill count, extra POs; confirmation + cancel
│   └── services/supplier-booking-api.service.ts
└── shared/
    ├── libs/receiving.util.ts           Labels, size preview, gate split, error text (pure, tested)
    ├── libs/supplier-booking.util.ts    Page-state mapping, baht parsing, extra-PO cleaning (pure, tested)
    ├── libs/po-email.util.ts            PO e-mail filter <-> URL query <-> API params, Thai labels (pure, tested)
    └── types/receiving.type.ts, supplier.type.ts, po-email.type.ts
```

Purchasing mounts beside `WAREHOUSE_ROUTES` inside the gated route (arrival memo per PO is still to come).
`INBOUND_OUTBOUND_ROUTES` lists the public supplier route BEFORE the gated one (same path prefix; the
router backtracks into the gated route for `warehouse/...`).

## Rules worth knowing before changing the board

- **The API orders the queue.** `board.queue` arrives in calling order (booked and on time first,
  then arrival time). Do not re-sort it here.
- **The supplier never picks a gate.** A gate is chosen on this screen when the truck is called.
  Free gates are one click; a gate that already has a truck takes two (arm, confirm) and sends
  `force: true`.
- **Gate types are a hint, never a block.** Gates carry `gateType` (LARGE / NORMAL / EXPRESS) and a
  visit carries `preferredGateType`; the matching gate buttons are starred, every gate stays
  clickable. Both fields are optional so an older API still works (`gateTypeOf`,
  `preferredGateTypeOf` in `receiving.util.ts`).
- **The timeline is a view, not a booking grid.** Bookings are per wide window; the 30-minute ruler
  only mirrors the Microsoft Bookings sheet staff used before. `buildTimeline` is pure and tested.
- Cancel is two clicks as well. No modals on this screen.
- Every write reloads the board, success or failure: a refusal (400/409 `{ error }`) means the
  screen was stale. The board also refreshes every 30 s.
- The warehouse code `BMS` is a constant in the page (`WAREHOUSE_CODE`); there is one receiving
  warehouse. The size cut points come from `GET /config`, never hardcode them.
- The supplier name is free text on purpose: a distributor truck (Zuellig, DKSH, DKLL) carries many
  vendor codes, and one truck can carry DN and HU bills together.

## Rules for the supplier pages

- **Anonymous.** The credential is a signed token bound to one PO (30 days). It lives in the URL
  (`?t=`) only: never `console.*`, never localStorage/sessionStorage, never put it in a route title.
- **One state signal.** The booking page is a discriminated union `TSupplierBookingView`
  (loading | invalidLink | unavailable | closedPo | form | booked); do not add booleans beside it.
  401 anywhere means invalidLink (link back to the entry page); 503/network means unavailable.
- **The entry page never reveals whether a PO exists:** 404 (not found and total mismatch) shows
  one text, `SESSION_NOT_FOUND_TEXT`.
- A full window is disabled, but the API has the last word: a 409 shows its `{ error }` text and
  reloads availability. Bill count is an estimate; the size preview reuses `classifyBills` with the
  cut points from the booking response.
- Extra POs (other POs on the same truck, max 30) are cleaned client-side by `cleanExtraOrders`
  (blank dropped, repeats and the token's own PO refused).
- Cancel is two clicks (arm, confirm), shown only while status is BOOKED. Changing a booking is
  cancel + book again.
- No employee header, no links into the internal app.

## Rules for the purchasing pages

Contract: `SUPPLIER-PO-EMAIL-PLAN.md` (workspace root), "Step 1 — the list"; `shared/types/po-email.type.ts` mirrors it.

- **No send until the e-mail format is decided.** No selection, no send button. Step 3 (send + log) adds them.
  The one row action is **ดูใบสั่งซื้อ** (view the PO document).
- **PO document** = `PoEmailApiService.getDocument(compType, orderNumb)` → `GET
  ${environment.oi}/inbound-outbound/po-emails/{compType}/{orderNumb}/document` (segments encoded,
  `responseType: 'blob'`, no auth header, `HttpClient` directly because `ApiService` has no `responseType`).
  200 is `application/pdf`; 400 `{ error }` / 404 `{ error: "ไม่พบใบสั่งซื้อ" }` arrive as a Blob, and the service
  parses them back to JSON so `apiErrorMessage` works.
  - The tab is opened **inside the click** (`DocumentTabService.open()` → `window.open('', '_blank')`, opener cut),
    then pointed at an object URL when the PDF arrives; the URL is revoked after 60 s. On failure the tab is
    closed and the `{ error }` text (else `เปิดใบสั่งซื้อไม่สำเร็จ`) is a toast. A blocked tab (`open()` returns
    `null`) is a toast asking to allow pop-ups, and nothing is fetched: a later `window.open` is outside the
    click and would be blocked too. Keep `window` / `URL` calls in that service so specs can fake them.
  - In-flight rows live in `openingDocuments` (a set of `compType:orderNumb`), not in the view union: that row's
    button is disabled with a spinner, other rows stay clickable.
  - The PDF is rendered from **live** PO data; no copy of what the legacy app e-mailed is kept. Rows with
    `wasEmailed(row)` (HU `emailSent === true`; DN is never flagged, it has no sent flag) show a muted hint
    "สร้างจากข้อมูลปัจจุบัน อาจต่างจากฉบับที่ส่งไปแล้ว".
- **Filters live in the URL query**, next to `emplCode`. The page reads them with `filterFromQuery` (a missing or
  invalid value falls back to the default: both companies, 30 days ending today, `unsent`) and writes them with
  `filterToQuery` using `queryParamsHandling: 'merge'`, so `emplCode` survives and an empty value removes its key.
- **One state signal.** `TPoEmailView` (loading | error | loaded); do not add booleans beside it. A 400 shows the
  API's `{ error }` text (bad range, over 180 days); any other failure shows one generic text.
- **The API decides what is listed and in what order** (open POs only, `orderDate` desc). Do not filter or sort here.
- **Every recipient is shown, and a bad token is flagged** (`badRecipients`). A PO whose approval is not `ready` is
  marked, never hidden.
- **DN has no sent flag** (`emailSent` null, label "ไม่ได้บันทึก (DN)"): `state=sent` returns no DN rows by design.

## Not to be confused with

`src/app/routes/inbound.route.ts`, `components/inbound-outbound/`, `service/ibob/` and
`environment.ibob` are the **supplier registration** leftovers of the old IB/OB project (backend
dn.api `/IbOb`). They are unrelated to this module.
