# Report API

Base path: `/v2/report`

Report endpoints expose pre-aggregated views for accounting and purchasing teams. All endpoints are read-only.

---

## GET /v2/report/accrual-state

Per-(contract, month) accrual summary from `vw_other_income_accrual_state`. Sums income entries for that contract+month into a single net figure — `AUTO`, `CN_CORRECTION`, and `MANUAL_CORRECTION` rows are included; `LAG_CORRECTION` rows are excluded (lag corrections adjust the supplier-side figure only, not the system accrual — see [`supplier-lag-design.md`](../supplier-lag-design.md) §6.2a).

### Query parameters

| Parameter      | Type             | Required | Description                                       |
| -------------- | ---------------- | -------- | --------------------------------------------------- |
| `contractType` | string           | **Yes**  | `order`, `branch`, or `promo` (case-insensitive)    |
| `contractId`   | int              | No       | Filter to a single contract                         |
| `monthFrom`    | string (yyyy-MM) | No       | Inclusive lower bound on month                      |
| `monthTo`      | string (yyyy-MM) | No       | Inclusive upper bound on month                       |

### Response `200 OK`

```json
[
  {
    "contractId": 1,
    "contractType": "ORDER",
    "month": "2026-01-01",
    "netOrderAmount": 950000.0,
    "estimateIncome": 14250.0
  },
  {
    "contractId": 1,
    "contractType": "ORDER",
    "month": "2026-02-01",
    "netOrderAmount": 800000.0,
    "estimateIncome": 12000.0
  }
]
```

### Notes

- `netOrderAmount = SUM(orderAmount)` across every entry (any type) for that contract+month. Corrections carry a signed `orderAmount`, so this already reflects CN/lag/manual adjustments netted against the `AUTO` estimate — no separate subtraction needed.
- `estimateIncome = SUM(amount)` across the same set of entries.
- `BRANCH` and `PROMO` contracts do not have order amounts; `netOrderAmount` will be `null` for those.
- This view reports **aggregates only**. `AUTO` and correction entries for the same contract+month can be picked into different settlements at different times, so there's no single `settlementId`/`state` that can represent a month as a whole anymore — use [`GET /v2/income-entries`](income-entry-api.md) (which supports a `state` filter) for per-row open/picked status.

### Error responses

| Status | Condition                                 |
| ------ | ------------------------------------------ |
| `400`  | `contractType` is missing                  |
| `400`  | `monthFrom` or `monthTo` is not `yyyy-MM`   |

## GET /v2/report/order-straddle

Read-only report of goods receipts under ORDER (DC/Rebate) contracts that the supplier billed in an earlier calendar month than we received them ("straddle"), and whether each one sits outside a posted settlement. One entry per contract, with the receipts that straddle.

A receipt qualifies for a contract when the receipt's supplier is the contract's `compCode`, the line's good is one of the contract's products, `billDate` falls inside the contract's `[startDate, endDate]` and the requested range, `receDate` is in a later calendar month than `billDate`, and the line subtotal is non-zero. Contracts without a spec are skipped. Paired contracts are not linked; each contract is reported alone.

### Query parameters

| Parameter      | Type   | Required | Description                                                             |
| -------------- | ------ | -------- | ----------------------------------------------------------------------- |
| `billDateFrom` | date   | **Yes**  | Inclusive lower bound on the supplier bill date (ISO `yyyy-MM-dd`)       |
| `billDateTo`   | date   | **Yes**  | Inclusive upper bound; must be on or after `billDateFrom`               |
| `compType`     | string | No       | `DN` or `HU` — only that side's receipts are read                       |
| `compCode`     | string | No       | Restrict to one supplier                                                |

### Response `200 OK`

```json
[
  {
    "contractId": 4,
    "compCode": "1234",
    "compName": "Some Supplier",
    "compType": "HU",
    "contractLabelId": 3,
    "contractLabelName": "DC",
    "settlementPeriod": 3,
    "startDate": "2026-01-01",
    "endDate": "2026-12-31",
    "totalAmount": 450000.0,
    "crossesSettlementAmount": 300000.0,
    "crossesContractEndAmount": 0.0,
    "openPeriodAmount": 150000.0,
    "crossedSettlements": [
      {
        "settlementId": 12,
        "periodName": "Q1-2026",
        "endDate": "2026-03-31",
        "straddleAmount": 300000.0,
        "manualCorrectionOrderAmount": 0.0,
        "lagCorrectionOrderAmount": 0.0
      }
    ],
    "receipts": [
      {
        "receNumb": "R2600123",
        "orderNumb": "PO2600045",
        "billNumb": "INV-889",
        "billDate": "2026-03-30",
        "receDate": "2026-04-02",
        "amount": 300000.0,
        "status": "CrossesSettlement",
        "settlementId": 12
      }
    ]
  }
]
```

### Status

First match wins, comparing dates only (time of day ignored):

| `status`             | Meaning                                                                                                        |
| -------------------- | -------------------------------------------------------------------------------------------------------------- |
| `CrossesSettlement`  | A posted settlement of the contract has `billDate <= settlement.endDate < receDate`; the earliest one is `settlementId`. The receipt was billed inside that settlement but received after it closed. |
| `CrossesContractEnd` | No settlement crossed, but `receDate > contract.endDate`                                                         |
| `OpenPeriod`         | Otherwise: the straddle falls within a settlement that is not yet posted                                         |

`crossedSettlements` lists only settlements at least one receipt crosses. `straddleAmount` is the sum of those receipts; `manualCorrectionOrderAmount` and `lagCorrectionOrderAmount` are the settlement's picked `MANUAL_CORRECTION` / `LAG_CORRECTION` entry order amounts (`0` when none), passed through so purchasing can see what the settlement already corrected.

### Notes

- `amount` uses the contract's net base: line subtotal scaled by `(totalCost - excluded discounts) / totalCost` per the spec's `exclude_dc/rebate/ince/comp`, then adjusted for VAT per `exclude_vat` — the same expression as the monthly order amount.
- `billDate` is taken as the supplier's cut-off: a receipt billed in one month and received in a later one is what the supplier counts in the earlier month.
- Results are ordered by `compCode`, `compType`, `contractId`; receipts by `billDate`, `receNumb`.

### Response `400 Bad Request`

```json
{ "error": "billDateFrom and billDateTo are required" }
```

Also returned for `billDateTo < billDateFrom` or `compType` not in `DN`/`HU`.
