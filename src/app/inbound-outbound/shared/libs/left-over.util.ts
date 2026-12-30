import { TCancellableStatus, TLeftRow, TReceivingBoard } from '../types/receiving.type';

type TCloseAction = {
  heading: string
  buttonLabel: string
  /** The status on screen, sent as `expectedStatus`. */
  status: TCancellableStatus
  reason: (staffCode: string) => string
}

/** Text of each kind of left-over row. An unloading truck is released by its time, so it has no close reason. */
export const LEFT_KIND: { unloading: { heading: string }, waiting: TCloseAction, booked: TCloseAction } = {
  unloading: { heading: 'รถยังไม่ได้ปล่อย' },
  waiting: {
    heading: 'เช็คอินแล้ว ยังไม่ได้เรียกเข้าประตู',
    buttonLabel: 'ปิดรายการ (ไม่ได้ลงของ)',
    status: 'WAITING',
    reason: code => `ค้างจากวันก่อน: เช็คอินแล้วไม่ได้เรียกเข้าประตู (${code})`,
  },
  booked: {
    heading: 'จองไว้ แต่รถไม่มา',
    buttonLabel: 'ปิดรายการ (รถไม่มา)',
    status: 'BOOKED',
    reason: code => `ค้างจากวันก่อน: รถไม่มาตามที่จอง (${code})`,
  },
}

const KIND_ORDER: TLeftRow['kind'][] = ['unloading', 'waiting', 'booked']

/** Every visit of an earlier day that is still open, grouped by kind; inside a kind the API's order is kept. */
export function buildLeftRows(board: Pick<TReceivingBoard, 'leftOpen' | 'leftPending'>): TLeftRow[] {
  const pending = board.leftPending ?? []
  return [
    ...(board.leftOpen ?? []).map(visit => ({ kind: 'unloading' as const, visit })),
    ...pending.filter(v => v.status === 'WAITING').map(visit => ({ kind: 'waiting' as const, visit })),
    ...pending.filter(v => v.status === 'BOOKED').map(visit => ({ kind: 'booked' as const, visit })),
  ]
}

/** The rows as the section shows them; a kind with no rows has no group. */
export function groupLeftRows(rows: TLeftRow[]) {
  return KIND_ORDER
    .map(kind => ({ kind, rows: rows.filter(r => r.kind === kind) }))
    .filter(g => g.rows.length > 0)
}
