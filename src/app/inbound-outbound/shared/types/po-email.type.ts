// Shapes of other-income-api `GET /inbound-outbound/po-emails` (SUPPLIER-PO-EMAIL-PLAN.md, step 1).
import { TCompType } from './receiving.type';

export type TPoApproval = 'ready' | 'waitCheck' | 'waitApprove'
/** 1 open, 2 partly received. The API never returns cancelled, received or closed POs. */
export type TPoOrderStat = '1' | '2'
export type TPoEmailState = 'unsent' | 'sent' | 'all'

export type TPoEmailRow = {
  compType: TCompType
  orderNumb: string
  /** yyyy-MM-dd */
  orderDate: string
  compCode: string
  compName: string | null
  /** Valid addresses, lower-cased, de-duplicated, in source order. */
  recipients: string[]
  /** Tokens of the supplier's address field that are not addresses, as written. */
  badRecipients: string[]
  orderStat: TPoOrderStat
  approval: TPoApproval
  allTotal: number | null
  /** HU: `emailSent = '1'`. null for DN, which does not track it. */
  emailSent: boolean | null
  /** The PO is on a BOOKED / WAITING / UNLOADING inbound visit. */
  booked: boolean
}

/** `compType: ''` means both companies. */
export type TPoEmailFilter = {
  compType: TCompType | ''
  /** yyyy-MM-dd, inclusive */
  from: string
  /** yyyy-MM-dd, inclusive */
  to: string
  compCode: string
  state: TPoEmailState
}

/** Query string of the API call; absent keys mean "no filter". */
export type TPoEmailApiParams = {
  compType?: TCompType
  from: string
  to: string
  compCode?: string
  state: TPoEmailState
}

/** The one state of the list page: do not add booleans beside it. */
export type TPoEmailView =
  | { kind: 'loading' }
  | { kind: 'error', message: string }
  | { kind: 'loaded', rows: TPoEmailRow[] }
