import { apiErrorMessage } from '../branch-pharmacist/branch-pharmacist.util';
import {
  SETTLE_MODES,
  TPosCardInfo,
  TSettleFilter,
  TSettleMode,
  TSettleModeInfo,
  UNSET,
  UNSET_EXPLAIN,
  UNSET_LABEL,
} from './pos-card-info.types';

const MODE_BY_CODE = new Map<string, TSettleModeInfo>(SETTLE_MODES.map(m => [m.mode, m]))

/** The registry entry for a stored value; null for null or a value outside the closed set. */
export const settleModeInfo = (value: string | null): TSettleModeInfo | null => MODE_BY_CODE.get(value ?? '') ?? null

/** Thai label; null = "ยังไม่กำหนด"; a value outside the set is shown as stored. */
export const settleLabel = (value: string | null): string =>
  value === null ? UNSET_LABEL : settleModeInfo(value)?.label ?? value

export const settleExplain = (value: string | null): string =>
  value === null ? UNSET_EXPLAIN : settleModeInfo(value)?.explain ?? ''

export const isSettleMode = (value: string): value is TSettleMode => MODE_BY_CODE.has(value)

/** Save is allowed only for a real mode that differs from the stored one. */
export const isChanged = (current: string | null, draft: string): boolean =>
  isSettleMode(draft) && draft !== current

/** Keyword over code and name, then the mode filter ('' = all, UNSET = null settleMode). */
export function filterCards(rows: readonly TPosCardInfo[], keyword: string, mode: TSettleFilter): TPosCardInfo[] {
  const q = keyword.trim().toLowerCase()
  return rows.filter(r => {
    if (mode === UNSET ? r.settleMode !== null : mode !== '' && r.settleMode !== mode) return false
    return !q || [r.cardCode, r.cardName].some(v => (v ?? '').toLowerCase().includes(q))
  })
}

export type TSettleCount = { filter: TSettleFilter; label: string; count: number }

/** One count per registry mode, in registry order, then "not set". */
export function summarize(rows: readonly TPosCardInfo[]): TSettleCount[] {
  return [
    ...SETTLE_MODES.map(m => ({ filter: m.mode as TSettleFilter, label: m.label, count: rows.filter(r => r.settleMode === m.mode).length })),
    { filter: UNSET as TSettleFilter, label: UNSET_LABEL, count: rows.filter(r => r.settleMode === null).length },
  ]
}

const STATUS_FALLBACK: Record<number, string> = {
  403: 'ผู้ทำรายการไม่มีสิทธิ์แก้ไขวิธีรับชำระ',
  409: 'ข้อมูลเปลี่ยนไปแล้ว กรุณารีเฟรชแล้วตรวจสอบอีกครั้ง',
  503: 'ระบบ POS ยังไม่พร้อมใช้งาน',
}

/** The API's own Thai text verbatim, else a short Thai line for the statuses worth explaining, else null. */
export function posCardInfoErrorMessage(err: unknown): string | null {
  return apiErrorMessage(err) ?? STATUS_FALLBACK[(err as { status?: number } | undefined)?.status ?? 0] ?? null
}
