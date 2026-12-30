// other-income-api `/pos-monitor` (docs/pos-monitor.md there). Dates arrive as ISO text.

export type TPosMonitorCheckKey =
  | 'APP_MIX' | 'LOT_GAP' | 'RECEIPT' | 'TRANSFER' | 'MEMBER_TYPE' | 'CLOSE' | 'CRM_SEND' | 'ETAX_SEND' | 'TILL' | 'OFFLINE'

export type TPosMonitorState = 'OK' | 'WARN' | 'PROBLEM' | 'UNKNOWN' | 'FIXED' | 'NOT_STARTED'
export type TPosMonitorProgram = 'DrugPOSApp' | 'DrugFront'
/** Also the last part of the address, so renaming one breaks links people have shared. */
export type TPosMonitorTab = 'overview' | 'usage' | 'lots' | 'receipt' | 'transfer' | 'close'

/** What every request carries. A new object, even with the same values, loads again. */
export type TPosMonitorScope = {
  emplCode: string
  branchCode: string
  /** yyyy-MM-dd */
  from: string
  /** yyyy-MM-dd */
  to: string
}

export type TPosMonitorBranch = {
  branchCode: string
  branchName: string | null
  zoneCode: string | null
  zoneName: string | null
  /** null = the branch's lots were never seeded */
  startedAt: string | null
  tills: number
}

export type TPosMonitorDay = { date: string; count: number; total: number | null; state: TPosMonitorState }

export type TPosMonitorCheck = {
  key: TPosMonitorCheckKey
  state: TPosMonitorState
  openCount: number
  message: string
  /** Empty when the check could not run. */
  days: TPosMonitorDay[]
}

export type TPosMonitorSummary = {
  branchCode: string
  startedAt: string | null
  checkedAt: string
  checks: TPosMonitorCheck[]
}

export type TPosMonitorUsageDay = { date: string; posBills: number; drugFrontBills: number; drugFrontAmount: number }

/** Consecutive bills of one day from one program. */
export type TPosMonitorRun = {
  date: string
  program: TPosMonitorProgram
  /** HH:mm */
  fromTime: string
  toTime: string
  bills: number
  amount: number
  firstBill: string
  lastBill: string
  cashCodes: string[]
  emplCodes: string[]
}

export type TPosMonitorAppUsage = { startedAt: string | null; days: TPosMonitorUsageDay[]; runs: TPosMonitorRun[] }

/** A stock adjustment (ADJ) or DrugFront return to HQ (RET) that moved stock but no lot. */
export type TPosMonitorStockDoc = {
  docNumb: string
  workType: 'ADJ' | 'RET'
  at: string
  by: string | null
  /** negative = out */
  stockChange: number
}

export type TPosMonitorLotGood = {
  goodCode: string
  goodName: string | null
  onhand: number
  lotSum: number
  /** lotSum - onhand */
  gap: number
  drugFrontUnits: number
  /** What transfers with no lot add to the gap: out is positive, in is negative. Absent from an API older than /transfers. */
  transferUnits?: number
  transferDocs?: string[]
  /** What stock adjustments and DrugFront returns to HQ add to the gap, same sign. Absent from an API older than stockDocs. */
  stockUnits?: number
  stockDocs?: TPosMonitorStockDoc[]
  plan: 'FIX' | 'REVIEW'
  reason: string
}

export type TPosMonitorLotFix = {
  card: string
  appliedAfter: string | null
  appliedBefore: string | null
  bills: number
  goods: number
  units: number
}

export type TPosMonitorLots = {
  startedAt: string | null
  checkedAt: string
  goodsOff: number
  unitsOff: number
  goodsFixable: number
  stockWithoutLot: number
  negativeLots: number
  ledgerMismatch: number
  goods: TPosMonitorLotGood[]
  fixes: TPosMonitorLotFix[]
}

/** A document received in DrugFront. Its goods are only the ones still waiting for lots. */
export type TPosMonitorReceipt = {
  docNumb: string
  at: string
  units: number
  goods: { goodCode: string; goodName: string | null; qty: number }[]
}

export type TPosMonitorTransferStatus =
  | 'DONE' | 'IN_TRANSIT' | 'NO_RECEIVER' | 'LOST' | 'SENT_TWICE' | 'OUT_NO_LOT' | 'WAIT_LOT' | 'LOT_FIXED'

export type TPosMonitorTransfer = {
  requNumb: string
  /** Seen from the branch on screen. */
  direction: 'OUT' | 'IN'
  otherBranch: string | null
  otherName: string | null
  at: string
  /** The program that sent it. */
  program: TPosMonitorProgram
  status: TPosMonitorTransferStatus
  state: TPosMonitorState
  /** Empty when the stock never moved at this branch. */
  goods: { goodCode: string; goodName: string | null; qty: number; missingLots: number }[]
}

export type TPosMonitorBigReturn = {
  returnNumb: string
  saleNumb: string | null
  amount: number
  /** Another bill of the same amount that day, most likely the re-ring. */
  reRingBill: string | null
}

export type TPosMonitorClose = {
  closeNumb: string
  closeDate: string
  closeTime: string | null
  emplCode: string | null
  program: TPosMonitorProgram
  cashSales: number
  returns: number
  expected: number
  counted: number
  /** counted - expected */
  difference: number
  returnsOverCap: TPosMonitorBigReturn[]
}

export type TPosMonitorMember = {
  custCode: string
  saleNumb: string
  saleDate: string
  custType: string | null
  closeNumb: string | null
}

export type TPosMonitorSendRow = {
  docNumb: string
  kind: string
  at: string
  rawStatus: string | null
  attempts: number
  resultCode: string | null
  state: 'SENT' | 'PENDING' | 'FAILED' | 'SKIPPED'
}

export type TPosMonitorSendGroup = { sent: number; pending: number; failed: number; rows: TPosMonitorSendRow[] }
export type TPosMonitorSends = { crm: TPosMonitorSendGroup; etax: TPosMonitorSendGroup }
