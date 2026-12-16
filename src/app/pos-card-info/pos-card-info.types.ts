// Mirrors other-income-api `/pos-card-info` (camelCase). Only CardInfo.settleMode is writable.

export type TSettleMode = 'CASH' | 'INTEG' | 'MANUAL' | 'EXTDOC' | 'NOCHG'

/** One row of the registry every select, legend and badge reads from. */
export type TSettleModeInfo = {
  mode: TSettleMode
  label: string
  /** One line: what the till does with a tender in this mode. */
  explain: string
  /** Bootstrap contextual colour for the badge. */
  tone: 'success' | 'primary' | 'info' | 'secondary' | 'dark'
}

/** The closed set, in display order. */
export const SETTLE_MODES: readonly TSettleModeInfo[] = [
  { mode: 'CASH', label: 'เงินสด', tone: 'success', explain: 'ชำระที่เครื่อง POS ได้เลย ไม่ผ่านผู้ให้บริการชำระเงิน' },
  { mode: 'INTEG', label: 'เชื่อมต่อเครื่องรูดบัตร/QR', tone: 'primary', explain: 'ต้องได้รับอนุมัติจากผู้ให้บริการชำระเงิน ถ้าไม่มีผู้ให้บริการรายใดรับรายการ เครื่อง POS จะปฏิเสธการชำระนี้' },
  { mode: 'MANUAL', label: 'คีย์มือ', tone: 'info', explain: 'รูดบัตรที่เครื่อง EDC ของธนาคารเอง แล้วแคชเชียร์เลือกวิธีชำระ ตัดยอดเหมือนเงินสด' },
  { mode: 'EXTDOC', label: 'ต้องมีเลขอ้างอิง', tone: 'secondary', explain: 'ต้องกรอกเลขอ้างอิง ถ้าเว้นว่างจะขายไม่ได้' },
  { mode: 'NOCHG', label: 'ไม่เก็บเงินที่เครื่อง', tone: 'dark', explain: 'บันทึกรายการไว้แต่ไม่เรียกเก็บเงินที่เครื่อง POS' },
]

/** Filter value for rows whose settleMode is null. */
export const UNSET = 'UNSET'
export type TUnset = typeof UNSET

export const UNSET_LABEL = 'ยังไม่กำหนด'
export const UNSET_EXPLAIN = 'เครื่อง POS จะไม่รับวิธีชำระนี้จนกว่าจะกำหนดวิธีรับชำระ'

/** '' = every row. */
export type TSettleFilter = '' | TSettleMode | TUnset

/** One tender, as listed by `GET /pos-card-info`. */
export type TPosCardInfo = {
  cardCode: string
  cardName: string | null
  /** '1' | '0' */
  showCard: string | null
  cardType: string | null
  cardOrder: number | null
  showOffline: string | null
  reqRefNumb: string | null
  sapCode: number | null
  perCreditCharge: number | null
  settleMode: string | null
  custTypeCount: number
}

/** One settleMode change, newest first. */
export type TPosCardInfoLog = {
  id: number
  cardCode: string
  oldSettleMode: string | null
  newSettleMode: string
  emplCode: string
  emplName: string | null
  changedAt: string
}

/** Body of `PUT /pos-card-info/settle-mode`. */
export type TSetSettleModeRequest = {
  cardCode: string
  settleMode: TSettleMode
  emplCode: string
}
