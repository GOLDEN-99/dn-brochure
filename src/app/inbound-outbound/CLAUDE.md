# Inbound-Outbound Module (goods-receiving slots)

Replacement of the old IB/OB booking screens (removed 2026-11-25, nobody used them). Laid out like
`src/app/other-income/` (v2): one self-contained folder with `routes/`, a subtree per role, and
`shared/`. Backend: other-income-api `InboundOutbound/` at `${environment.oi}/inbound-outbound`.

The rule, the survey numbers behind it and what is still undecided live with the API:
`other-income-api/InboundOutbound/docs/receiving-slot-design.md` (why) and
`receiving-slot-api.md` (shapes — `shared/types/receiving.type.ts` mirrors it).

## What exists

Three roles: **purchasing** `/inbound-outbound/purchasing/po-emails` (employee gate), **warehouse** `/inbound-outbound/warehouse/board` and `/inbound-outbound/warehouse/print` (employee gate) and **supplier**
`/inbound-outbound/supplier` + `/inbound-outbound/supplier/booking?t=<token>` (public, no gate).

```
src/app/inbound-outbound/
├── routes/inbound-outbound.route.ts     Mounted in app.routes.ts; employee gate (same as Other Income v2)
├── warehouse/
│   ├── warehouse.routes.ts
│   ├── components/
│   │   ├── forms/walk-in-check-in-form/   Truck without a booking
│   │   └── pages/
│   │       ├── receiving-board-page/      Check-in, queue, gates — the gate-house screen
│   │       └── receiving-print-page/      One day's queue on paper (`?date=`, default tomorrow)
│   └── services/receiving-api.service.ts
├── purchasing/                          Employee gate: open POs, e-mailed to suppliers from their row
│   ├── purchasing.routes.ts             PURCHASING_ROUTES: `purchasing/po-emails`
│   ├── components/pages/po-email-list-page/   Filters in the URL query, one view-state union, table, PO PDF per row
│   ├── components/panels/po-booking-panel/    Arrival memo: book / see / cancel a receiving window for one PO (inline under its row)
│   ├── components/panels/po-send-panel/       E-mail one PO: where it goes, note, send, resend confirmation (inline under its row)
│   ├── components/panels/po-text-panel/       The company's standing text in every PO e-mail (above the list)
│   └── services/
│       ├── po-email-api.service.ts      GET /inbound-outbound/po-emails, GET .../{compType}/{orderNumb}/document (PDF),
│       │                                .../booking (GET, POST), .../booking/availability, .../booking/cancel,
│       │                                send-config, texts/{compType} (GET, PUT), .../{compType}/{orderNumb}/send
│       └── document-tab.service.ts      window.open + object URL for the PDF (faked in specs)
├── supplier/                            Public: no employee, no internal links
│   ├── supplier.routes.ts
│   ├── components/pages/
│   │   ├── supplier-entry-page/         Company + PO number + PO total -> session -> booking page
│   │   └── supplier-booking-page/       Pick date/window, bill count, extra POs; confirmation + cancel
│   └── services/supplier-booking-api.service.ts
└── shared/
    ├── libs/receiving.util.ts           Labels, size preview, gate split, error text (pure, tested)
    ├── libs/open-days.util.ts          Date steps and the closed weekdays: is it closed, next open day, texts (pure, tested)
    ├── libs/release-time.util.ts        Typed release time: request string, client check, edited marker (pure, tested)
    ├── libs/print-list.util.ts          Board of any day -> printed rows (pure, tested)
    ├── libs/left-over.util.ts           Visits left from earlier days -> one list of rows by what staff can do (pure, tested)
    ├── libs/supplier-booking.util.ts    Page-state mapping, baht parsing, extra-PO cleaning and paste (tested)
    ├── libs/field-limits.ts             API length limits of the free-text fields, note counter
    ├── libs/po-email.util.ts            PO e-mail filter <-> URL query <-> API params, Thai labels (pure, tested)
    ├── libs/po-booking.util.ts          Arrival memo: default date, "no window" hint, POST body, status labels (pure, tested)
    ├── libs/po-email-send.util.ts       PO e-mail: mode banner, why a send is off, POST body, refusal → panel, row after send (pure, tested)
    └── types/receiving.type.ts, supplier.type.ts, po-email.type.ts, po-booking.type.ts
```

Purchasing mounts beside `WAREHOUSE_ROUTES` inside the gated route (the arrival memo per PO is the booking panel on the PO list).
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
- **Cancel sends `expectedStatus`** (`POST visits/{id}/cancel` `{ reason, expectedStatus }`): `BOOKED` from the
  "not arrived" list, `WAITING` from the queue, so a screen that has not refreshed cannot cancel a truck another screen
  checked in (409 `VISIT_CHANGED`). The armed state carries that status, so a truck that moved list is armed again.
- Every write reloads the board, success or failure: a refusal (400/404/409 `{ error, code }`, `code` null when uncoded) means the
  screen was stale. The board also refreshes every 30 s. The server's Thai text is shown as is;
  `boardRefusalText` translates only the three English texts an older API sends. After `GATE_BUSY` the
  reloaded gate shows as occupied, so doubling takes the usual two presses; never force automatically.
- An expected truck shows supplier, window, companies, size, bill estimate, every PO number
  (`orderRefLabel`), the note, and `จองโดย <createdBy>` (nothing when the API sends none). Two bookings
  of one supplier in one window must stay tellable apart.
- The warehouse code `BMS` is a constant in the page (`WAREHOUSE_CODE`); there is one receiving
  warehouse. The size cut points come from `GET /config`, never hardcode them.
- The supplier name is free text on purpose: a distributor truck (Zuellig, DKSH, DKLL) carries many
  vendor codes, and one truck can carry DN and HU bills together.

## Typed release time

Staff forget to press release, so the time can be typed. Contract (API written in parallel):
`POST visits/{id}/finish` takes `{ finishedAt, by }` for a truck still unloading, `POST visits/{id}/finish-time`
the same body for a DONE truck; visits carry `finishEditedBy` / `finishEditedAt`.

- **The one-press "ปล่อยรถ" sends no typed time** (`{}`); the server stamps it.
- **`finishedAt` is `yyyy-MM-ddTHH:mm` local wall clock, no offset.** For today's board the date is the visit's date; staff type the time of day only.
  Compare these as strings; do not put them through `Date`.
- **One editor state** (`TReleaseEditor`: closed | release | releaseEarlier | correct) for the whole board, inline, no modal. It stays open on a
  server refusal and closes when the write is accepted.
- The client refuses a time before the gate call or after now (`checkReleaseTime`); the server has the last word.
- A visit with `finishEditedBy` shows `editedMarker` beside its release time, on the done list and the printed sheet.
- An API without these fields ignores the body of `finish` and stamps its own time, and has no `finish-time`: deploy the API first.

## Left from an earlier day

A visit that did not finish on its own day. `board.leftOpen` holds those still UNLOADING (oldest first), `board.leftPending` those
still WAITING or BOOKED (31-day lookback, by visit date, WAITING first). Both are optional (missing = `[]`), and neither is in
another list or count. When either has rows, a red section above the queue (both views) lists them.

- **One list** (`buildLeftRows`, `left-over.util.ts`): `TLeftRow` is `{ kind: 'unloading' | 'waiting' | 'booked', visit }`, the kind being
  what staff can do. `LEFT_KIND` holds each kind's heading, button label, expected status and reason; groups show in that order.
- **Unloading: no one-press release there**, it would store today's time for a truck that left on an earlier day.
  "ระบุเวลาออก" opens the same editor as `releaseEarlier`: date (default the visit's date, min the day of the call, max today) and
  time (empty, so staff must type it). It posts to the same `finish`.
- `checkReleaseTime(visit, time, now, date)` covers both cases; a refusal names the call's dd/MM when it was on an earlier day.
- **Waiting and booked: close it**, so the PO can be booked again. It is the queue's two-step `cancel` (`expectedStatus` = the row's
  status) with a fixed reason carrying the staff code (`ค้างจากวันก่อน: … (<code>)`); with no employee nothing is sent. A truck
  still at the warehouse is checked in again today.
- The printed queue and the timeline do not include any of them.

## The printed queue

`warehouse/print?date=yyyy-MM-dd` (default tomorrow by the device clock) reads the same board endpoint with `date`.

- **One layout for any day** (`buildPrintRows`): booked trucks by window, then walk-ins by queue number, cancelled last under their
  own heading (not counted). Unknown queue number, phone, arrival, gate and release are empty cells to write in: the sheet is
  the fallback when the screen is down.
- Columns: คิว, ช่วงเวลา, ผู้ส่งสินค้า / ใบสั่งซื้อ / หมายเหตุ, บิล / ขนาด / ประตูแนะนำ, จองโดย, เบอร์โทร (`driverPhone`), มาถึง, ประตู, ออก, สถานะ.
- "พิมพ์เมื่อ" is stamped on `beforeprint` (button and Ctrl+P); "ข้อมูล ณ" is the board's `serverNow`, so a reprint of a page left
  open shows its data is old. The page does not refresh itself.
- A supplier's own cancellation is stored as the reason `supplier`; `cancelReasonLabel` shows it as ยกเลิกโดยซัพพลายเออร์.
  Every other reason prints as stored. Use that helper wherever a `cancelReason` is displayed.
- The sheet header sits in `thead` so it repeats on every page. Screen-only controls use `d-print-none`; `@page` is A4 landscape.

## Refusals from the API

Every refusal body is `{ error: string, code?: string | null }`; `error` is Thai text to show as is. Codes: `GATE_BUSY`,
`VISIT_CHANGED`, `BOOKING_CHANGED`, `BOOKING_GONE`, `WINDOW_FULL`, `ORDER_ALREADY_BOOKED`, `PO_CLOSED`, `PO_NOT_FOUND`, `BUSY_RETRY` (503), `INTERNAL` (500), `FIELD_TOO_LONG` (400).
`BUSY_RETRY` and `INTERNAL` on a save or check-in show the server's text, keep the form filled and leave the button
enabled; the generic text is only for a failure with no body.
An older API sends no code, so branch with `isRefusal(err, code, legacyStatus)` (`receiving.util.ts`), which falls back
to the status only when there is no code.

- **Cancel sends `visitId`**, the booking on screen (purchasing `{ cancelledBy, visitId }`, supplier `{ token, visitId }`).
- `BOOKING_CHANGED` (or any 409): show the message and re-read the booking; nothing is cancelled.
- `BOOKING_GONE` (or a code-less 404): show the message (`BOOKING_GONE_TEXT` when there is none) and re-read the booking.
- Both re-reads go through `load(notice)` → `enter(info, notice)` on the panel and the supplier page, the same path as
  opening it, so there is one place that builds a fresh form. Do not patch the view from booking info anywhere else.

## Closed weekdays

The warehouse does not receive on Sundays. `closedWeekdays` (0 = Sunday … 6 = Saturday) comes on the supplier and purchasing
booking info; it is optional and means `[]` when an older API omits it. Both booking screens use `open-days.util.ts`; do no date
maths in a component.

- The default date is the first open day at or after the old default. One line under the date names the closed weekdays.
- A native date input cannot disable weekdays, so the guard is on the chosen date: the message replaces the window choices
  (the panel's "no window" too), no availability is read and submit is disabled.
- A stale page can still be refused with 400 `CLOSED_DAY` (booking or availability read): show the server's text, keep the form.

## Free-text fields

- Every free-text input takes its `maxlength` from `FIELD_MAX` (`shared/libs/field-limits.ts`), which mirrors the
  API limits; never a literal in a template. Long fields show `n/max` from 50 characters below the limit (`lengthCounter`;
  `noteCounter` for the 500-character notes).
- Pasting several PO numbers (comma, whitespace, newline, slash) into an extra-PO field fills one row each
  (`orderPaste`), because `maxlength` would cut them into a wrong number. Numbers past 30 rows are named in the error.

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

- **Row actions:** **ส่งอีเมล** (send panel), **จองคิว** (arrival memo), **ดูใบสั่งซื้อ** (PO document). No selection, no bulk
  send: one PO, one mail. The send and booking panels share one slot under the rows (`rowPanel`, a `{ kind, key }` union).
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
    `wasEmailed(row)` (HU `emailSent === true`, or any `lastSend`, DN included) show a muted hint
    "สร้างจากข้อมูลปัจจุบัน อาจต่างจากฉบับที่ส่งไปแล้ว".
- **Filters live in the URL query**, next to `emplCode`. The page reads them with `filterFromQuery` (a missing or
  invalid value falls back to the default: both companies, 30 days ending today, `unsent`) and writes them with
  `filterToQuery` using `queryParamsHandling: 'merge'`, so `emplCode` survives and an empty value removes its key.
- **One state signal.** `TPoEmailView` (loading | error | loaded); do not add booleans beside it. A 400 shows the
  API's `{ error }` text (bad range, over 180 days); any other failure shows one generic text.
- **The API decides what is listed and in what order** (open POs only, `orderDate` desc). Do not filter or sort here.
- **Every recipient is shown, and a bad token is flagged** (`badRecipients`). A PO whose approval is not `ready` is
  marked, never hidden.
- **Sent state:** a send from this page (`lastSend`, from `inbound_po_email_log`) decides first, DN included, and a
  test-server send reads "ส่งทดสอบแล้ว". Else HU's legacy `emailSent`; DN's legacy sends are recorded nowhere ("ไม่ได้บันทึก (DN)").
  `lastSend` is optional: an API older than other-income-api #54 does not send it.

## Rules for the PO e-mail (send panel and standing text)

Contract: other-income-api `InboundOutbound/docs/receiving-slot-api.md`, "Sending a PO e-mail".

- **The server decides where mail goes.** `GET send-config` is read once on open: `off` turns every send button off (banner),
  `redirect` shows a warning banner with the test inbox and test suppliers, `live` shows nothing. A failed read keeps the
  buttons on with a notice: the server still refuses. Never decide recipients here; the panel only shows them.
- **A send button is off** only for what the server would refuse anyway (`sendBlockedReason`): server off, approval not
  `ready`, not a test supplier on the test server, no valid address when live. The reason shows under the button, except
  "server off", which is the banner's.
- **One state signal** `TPoSendPanel` (form | sending | sent | stuck); the note and the tester address are signals beside it,
  so a refusal leaves them filled. `PO_EMAIL_JUST_SENT` offers **ยืนยันส่งซ้ำ**, which posts `resend: true`; the first press
  never does. `PO_EMAIL_NOT_RECORDED` (the mail went out, the log did not) is `stuck`: no send button again in that panel.
- **After a send the row is patched**, not reloaded (`rowAfterSend`: `lastSend`, count + 1, HU `emailSent` when the API
  marked it), and the panel stays open on what was sent, the redirect note and the link expiry.
- **Standing text** (`app-po-text-panel`): one company at a time, HU or DN; an answer for the other company is ignored. The
  legacy default is shown under a fold and copied into the draft only on request, never saved by itself. Links in the
  draft are warned about (the mail already carries the supplier's booking link). Save is off until the draft differs.
- `sentBy` / `updatedBy` is `OtherIncomeEmplAuthService.employee().emplCode`; with no employee nothing is sent.

## Rules for the arrival memo (booking panel on the PO list)

Purchasing books a receiving window for one PO from its row. Contract (fixed, API written in parallel): base
`${environment.oi}/inbound-outbound/po-emails/{compType}/{orderNumb}/booking`, segments encoded, errors `{ error }` in Thai.
`PoEmailApiService`: `getBooking` (GET, `TSupplierBookingInfo` + `fallbackDaysAhead`, `fallbackTries`; `bookableFrom` is today for
staff; 404 no such PO), `getAvailability` (GET `/availability?date=`), `book` (POST, 201 `{ booking, fallbackUsed }`; 409 window full,
every fallback day full or PO already booked; 400 closed PO or bad input), `cancelBooking` (POST `/cancel` `{ cancelledBy, visitId }`, 204; 404 none, 409 booking changed or truck checked in).

- **Inline panel, no modal.** The "จองคิวรับ" cell is a button (จองคิว / ดูการจอง); it opens `app-po-booking-panel` in a row under
  the PO row, one at a time (`bookingKey` on the page). The panel sticks to the viewport's left edge (`min(44rem, 100vw - 2rem)`) inside a
  `table-responsive` wrapper, so the page itself never scrolls sideways at phone width. A list reload closes it.
- **One state signal.** `TPoBookingPanel` (closed | loading | error | form | saving | booked) in the panel component; the booked
  state carries `saved` (this screen's own save, else null) and the cancel step (`idle | armed | sending`) and its error. Typed form fields (date, window, bill
  count, extra POs, note) are separate signals so a refusal leaves the form filled. Do not add booleans beside the union.
- **The window choice is a union** (`TWindowChoice`: `auto` | `window` | `unset`), never a nullable id. `auto` ("no window") is
  only the initial state or an explicit press. A chosen window survives a date change while the new date has room for it
  (`recheckWindowChoice`); when it is full or cannot be checked, or a save is refused with `WINDOW_FULL` (code-less 409),
  the choice is `unset`: the reason shows above the windows and saving is blocked until staff pick again.
- **"No window" is the first and default choice** (`ไม่ระบุช่วงเวลา (ระบบจองช่วงสุดท้ายของวัน)`). It posts `windowId: null`. If the date is
  also the default (`bookableFrom + fallbackDaysAhead`, clamped to `bookableTo`, then the first open day) it posts `visitDate: null`, so the API applies its own
  fallback day; otherwise the chosen date. The hint under the choice (`noWindowHint`, only while `auto`) names the day and says a full day moves on to the next open day, using `fallbackTries`.
- **The success banner is for this screen's own save** (`saved` not null). A booking that was read, on open or after a
  refused cancel, shows none.
- **Fallback is announced.** `fallbackUsed: true` shows "ระบบเลือกช่วงเวลาให้: <date> <window>" (the system chose, not staff).
- **The staff code** (`createdBy`, `cancelledBy`) is `OtherIncomeEmplAuthService.employee().emplCode`, like the board's `checkedInBy`; with no
  employee nothing is sent and the panel says so.
- **Real windows** come from `getAvailability` for the chosen date (reloaded when the date changes and after a `WINDOW_FULL`); a full window is
  disabled, the API still has the last word. Bill count and its size label reuse `parseBillCount` / `classifyBills` with the info's cut points;
  extra POs reuse `cleanExtraOrders`.
- **Cancel is two clicks, only while status is BOOKED**; otherwise the button is disabled with the reason (`cancelBlockedText`). Refusals follow
  "Refusals from the API" above. Changing a booking is cancel + book again.
- **The row flips without a list reload:** the panel emits `bookedChange(boolean)`; the page patches that row's `booked`.

## Not to be confused with

`src/app/routes/inbound.route.ts`, `components/inbound-outbound/`, `service/ibob/` and
`environment.ibob` are the **supplier registration** leftovers of the old IB/OB project (backend
dn.api `/IbOb`). They are unrelated to this module.
