import { TReceivingBoard, TVisit } from '../types/receiving.type';
import { VISIT_STATUS_LABEL } from './po-booking.util';
import { cancelReasonLabel, companiesLabel, GATE_TYPE_LABEL, preferredGateTypeOf, SIZE_LABEL } from './receiving.util';
import { clockLabel, editedMarker } from './release-time.util';
import { orderRefLabel } from './supplier-booking.util';

export const WALK_IN_WINDOW_LABEL = 'ไม่ได้จอง'

/** One truck of the printed queue. Empty strings are the boxes staff fill in by hand. */
export type TPrintRow = {
  visitId: number
  /** `booked` rows first by window, then `walkIn` by queue number, `cancelled` last. */
  group: 'booked' | 'walkIn' | 'cancelled'
  windowLabel: string
  /** True on the first row of a window (or of the walk-ins, or of the cancelled ones). */
  startsGroup: boolean
  queueNo: string
  supplierName: string
  /** PO numbers, or the companies on board for a truck that listed none. */
  orders: string
  note: string
  billCount: number
  sizeLabel: string
  gateTypeLabel: string
  bookedBy: string
  phone: string
  arrivedAt: string
  gateName: string
  finishedAt: string
  editedMarker: string
  status: string
  cancelReason: string
}

const GROUP_ORDER: Record<TPrintRow['group'], number> = { booked: 0, walkIn: 1, cancelled: 2 }
const LAST = Number.MAX_SAFE_INTEGER

/** "8:00–10:00" → 480; a label without a time sorts last. */
function windowStart(label: string | null): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(label ?? '')
  return m ? Number(m[1]) * 60 + Number(m[2]) : LAST
}

function groupOf(v: TVisit): TPrintRow['group'] {
  if (v.status === 'CANCELLED') return 'cancelled'
  return v.source === 'WALK_IN' ? 'walkIn' : 'booked'
}

const startOf = (v: TVisit) => v.source === 'WALK_IN' ? LAST : windowStart(v.windowLabel)

/** Every truck of the board's day as one flat list in printing order. */
export function buildPrintRows(board: TReceivingBoard): TPrintRow[] {
  const visits = [...board.expected, ...board.queue, ...board.gates.flatMap(g => g.unloading), ...board.done, ...board.cancelled]
  visits.sort((a, b) =>
    GROUP_ORDER[groupOf(a)] - GROUP_ORDER[groupOf(b)]
    || startOf(a) - startOf(b)
    || (a.queueNo ?? LAST) - (b.queueNo ?? LAST)
    || a.id - b.id)

  const groupKey = (v: TVisit) => groupOf(v) === 'booked' ? `booked:${v.windowLabel}` : groupOf(v)
  return visits.map((v, i) => ({
    visitId: v.id,
    group: groupOf(v),
    windowLabel: v.source === 'WALK_IN' ? WALK_IN_WINDOW_LABEL : v.windowLabel ?? '-',
    startsGroup: i === 0 || groupKey(v) !== groupKey(visits[i - 1]),
    queueNo: v.queueNo === null ? '' : String(v.queueNo),
    supplierName: v.supplierName,
    orders: v.orders.map(orderRefLabel).join(', ') || companiesLabel(v),
    note: v.note ?? '',
    billCount: v.billCount,
    sizeLabel: SIZE_LABEL[v.sizeClass],
    gateTypeLabel: GATE_TYPE_LABEL[preferredGateTypeOf(v)],
    bookedBy: v.source === 'WALK_IN' || !v.createdBy ? '' : v.createdBy === 'SUPPLIER' ? 'ซัพพลายเออร์' : v.createdBy,
    phone: v.driverPhone ?? '',
    arrivedAt: clockLabel(v.arrivedAt),
    gateName: v.gateName ?? '',
    finishedAt: clockLabel(v.finishedAt),
    editedMarker: editedMarker(v),
    status: VISIT_STATUS_LABEL[v.status],
    cancelReason: v.status === 'CANCELLED' ? cancelReasonLabel(v.cancelReason) : '',
  }))
}
