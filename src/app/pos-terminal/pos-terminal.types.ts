// Mirrors HUGInHouseApi Entity/PosTerminal.cs, served by other-income-api `/pos-terminal` (camelCase).

export type TPosTerminalState = 'UNCONFIRMED' | 'CONFIRMED'

/** '' = both states. */
export type TPosTerminalStateFilter = '' | TPosTerminalState

/** The open row (validTo IS NULL) of one till. */
export type TPosTerminal = {
  id: number
  registerNumb: string
  regiNo: number
  branchCode: string
  branchName: string | null
  terminalDigit: number
  /** What the till reported on its first login; null = none. */
  posNumber: string | null
  offlineReceipt: boolean
  state: TPosTerminalState
  validFrom: string
  openedBy: string | null
  confirmedBy: string | null
  declarationRef: string | null
  note: string | null
  /** RegisterInfo.regiStat under appName 'DrugFront': '2' = approved, null = no row. */
  drugFrontRegiStat: string | null
}

/** One thing the POS API's terminal check found (insert-only). */
export type TPosTerminalFinding = {
  id: number
  foundAt: string
  kind: string
  registerNumb: string | null
  regiNo: number | null
  branchCode: string | null
  recordedBranch: string | null
  terminalDigit: number | null
  emplCode: string | null
  subject: string | null
  posTerminalId: number | null
  detail: string
}

export type TPosTerminalListQuery = { branchCode: string; state: TPosTerminalStateFilter }

export type TPosTerminalFindingQuery = { branchCode: string; kind: string; from: string; to: string }

export type TPosTerminalPermission = { allowed: boolean }

/** Body of `POST /pos-terminal/confirm`. The three till values are typed as read on the till, never copied from the row. */
export type TPosTerminalConfirmRequest = {
  id: number
  branchCode: string
  terminalDigit: number
  /** '' = the till reports no POS Number. */
  posNumber: string
  declarationRef?: string
  note?: string
  emplCode: string
}

/**
 * Body of `POST /pos-terminal/reject`. Closes the till's open UNCONFIRMED row; the till then shows its
 * registration step again and the branch can send a corrected request.
 */
export type TPosTerminalRejectRequest = {
  id: number
  reason: string
  emplCode: string
}

export type TPosTerminalRejected = { id: number; rejectedAt: string; rejectedBy: string }

export const BRANCH_CODE_MAX_LENGTH = 3
export const POS_NUMBER_MAX_LENGTH = 20
export const DECLARATION_REF_MAX_LENGTH = 100
export const NOTE_MAX_LENGTH = 200
/** The API stores `Rejected: <reason>` in the 200-character note. */
export const REJECT_REASON_MAX_LENGTH = 180

/** DrugFront RegisterInfo.regiStat value for an approved registration. */
export const DRUGFRONT_APPROVED = '2'
