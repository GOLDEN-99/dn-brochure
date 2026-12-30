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
  /** null when this API never sent it; absent from an API older than other-income-api #54. */
  lastSend?: TPoEmailLastSend | null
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

/** `GET /po-emails/send-config`: what this server does with a send. */
export type TPoEmailMode = 'off' | 'redirect' | 'live'

export type TPoEmailSendConfig = {
  mode: TPoEmailMode
  /** `redirect` only: the inboxes that receive every mail. */
  redirectTo: string[]
  /** `redirect` only: domains a tester's own `to` may use. */
  allowedDomains: string[]
  /** `redirect` only, when set: `HU:1008`-style entries, the only suppliers whose POs this server sends. */
  testSuppliers: string[] | null
}

/** The newest successful send from this API; the legacy app's sends are not in it. */
export type TPoEmailLastSend = {
  /** Database clock, no offset. */
  at: string
  by: string
  mode: 'redirect' | 'live'
  count: number
}

/** `GET` / `PUT /po-emails/texts/{compType}`: the company's standing text under the booking link. */
export type TPoEmailText = {
  compType: TCompType
  /** null until purchasing first saves one: mails then carry no standing text. */
  text: string | null
  updatedBy: string | null
  updatedAt: string | null
  /** The legacy app's default, a starting point only. */
  legacyText: string | null
  /** Links in `text`, or in `legacyText` while nothing is saved. */
  links: string[]
}

export type TPoEmailSendReq = {
  sentBy: string
  /** `redirect` only: one tester address of an allowed domain; null uses the server's redirect inbox. */
  to: string | null
  resend: boolean
  note: string | null
}

export type TPoEmailSendRes = {
  logId: number
  mode: 'redirect' | 'live'
  sentTo: string[]
  /** The supplier's addresses; in `redirect` the mail did not go there. */
  intendedTo: string[]
  linkExpiresAt: string
  emailSentMarked: boolean
}

/**
 * The send panel under a row. `stuck` is the mail that went out without its log row: the page never offers
 * to send it again, because a second click would mail the supplier twice.
 */
export type TPoSendPanel =
  | { kind: 'form', error: string | null, offerResend: boolean }
  | { kind: 'sending' }
  | { kind: 'sent', res: TPoEmailSendRes }
  | { kind: 'stuck', message: string }

/** The standing-text editor of one company. `saved` is what the server holds; the draft is a signal beside it. */
export type TPoTextPanel =
  | { kind: 'loading' }
  | { kind: 'error', message: string }
  | { kind: 'ready', saved: TPoEmailText, error: string | null, justSaved: boolean }
  | { kind: 'saving', saved: TPoEmailText }
