import { HttpErrorResponse } from '@angular/common/http';
import { z } from 'zod';
import { apiErrorMessage } from '../branch-pharmacist/branch-pharmacist.util';
import {
  BRANCH_CODE_MAX_LENGTH,
  DECLARATION_REF_MAX_LENGTH,
  DRUGFRONT_APPROVED,
  NOTE_MAX_LENGTH,
  POS_NUMBER_MAX_LENGTH,
  REJECT_REASON_MAX_LENGTH,
  TPosTerminal,
  TPosTerminalConfirmRequest,
  TPosTerminalState,
} from './pos-terminal.types';

export const STATE_LABEL: Record<TPosTerminalState, string> = {
  UNCONFIRMED: 'รอยืนยัน',
  CONFIRMED: 'ยืนยันแล้ว',
}

export const stateLabel = (state: string) => STATE_LABEL[state as TPosTerminalState] ?? state

/** null = DrugFront has approved this machine; otherwise the plain warning IT should read before confirming. */
export function drugFrontWarning(regiStat: string | null): string | null {
  if (regiStat === DRUGFRONT_APPROVED) return null
  return regiStat === null
    ? 'DrugFront ไม่มีการลงทะเบียนเครื่องนี้'
    : `DrugFront ยังไม่อนุมัติเครื่องนี้ (สถานะ ${regiStat})`
}

/** Free-text match over branch code/name, POS Number and register number. */
export function filterTerminals(rows: readonly TPosTerminal[], keyword: string): TPosTerminal[] {
  const q = keyword.trim().toLowerCase()
  if (!q) return [...rows]
  return rows.filter(r =>
    [r.branchCode, r.branchName, r.posNumber, r.registerNumb, String(r.regiNo)]
      .some(v => (v ?? '').toLowerCase().includes(q)))
}

// ── confirm form ──

/** The raw form values, all as typed. */
export type TConfirmDraft = {
  branchCode: string
  terminalDigit: string
  posNumber: string
  declarationRef: string
  note: string
}

export const EMPTY_CONFIRM_DRAFT: TConfirmDraft = { branchCode: '', terminalDigit: '', posNumber: '', declarationRef: '', note: '' }

const confirmSchema = z.object({
  branchCode: z.string().trim()
    .min(1, 'กรอกรหัสสาขาตามที่หน้าจอเครื่องแสดง')
    .max(BRANCH_CODE_MAX_LENGTH, `รหัสสาขาไม่เกิน ${BRANCH_CODE_MAX_LENGTH} ตัวอักษร`),
  terminalDigit: z.string().trim()
    .regex(/^[1-9]$/, 'หลักเครื่องต้องเป็นเลข 1-9'),
  // '' is valid: the till reports it has no POS Number.
  posNumber: z.string().trim()
    .max(POS_NUMBER_MAX_LENGTH, `POSNumber ไม่เกิน ${POS_NUMBER_MAX_LENGTH} ตัวอักษร`),
  declarationRef: z.string().trim()
    .max(DECLARATION_REF_MAX_LENGTH, `เลขที่เอกสารอ้างอิงไม่เกิน ${DECLARATION_REF_MAX_LENGTH} ตัวอักษร`),
  note: z.string().trim()
    .max(NOTE_MAX_LENGTH, `หมายเหตุไม่เกิน ${NOTE_MAX_LENGTH} ตัวอักษร`),
})

export type TConfirmField = keyof TConfirmDraft

export type TConfirmValidation =
  | { ok: true; request: Omit<TPosTerminalConfirmRequest, 'emplCode'> }
  | { ok: false; errors: Partial<Record<TConfirmField, string>> }

/** Checks what the server checks first, so a typo costs no round trip. The server still compares with the row. */
export function validateConfirm(id: number, draft: TConfirmDraft): TConfirmValidation {
  const parsed = confirmSchema.safeParse(draft)
  if (!parsed.success) {
    const errors: Partial<Record<TConfirmField, string>> = {}
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as TConfirmField
      errors[field] ??= issue.message
    }
    return { ok: false, errors }
  }
  const v = parsed.data
  return {
    ok: true,
    request: {
      id,
      branchCode: v.branchCode,
      terminalDigit: Number(v.terminalDigit),
      posNumber: v.posNumber,
      ...(v.declarationRef ? { declarationRef: v.declarationRef } : {}),
      ...(v.note ? { note: v.note } : {}),
    },
  }
}

// ── reject ──

/** Thai message when the reject reason is unusable, null when it passes (the server checks the same). */
export function validateRejectReason(reason: string): string | null {
  const r = reason.trim()
  if (!r) return 'กรอกเหตุผลที่ปฏิเสธ เพื่อแจ้งสาขาให้แก้ไขแล้วส่งคำขอใหม่'
  if (r.length > REJECT_REASON_MAX_LENGTH) return `เหตุผลไม่เกิน ${REJECT_REASON_MAX_LENGTH} ตัวอักษร`
  return null
}

// ── findings filter ──

/** yyyy-MM-dd or empty (empty = the server's default of the last 7 days). */
export function validateFindingRange(from: string, to: string): string | null {
  if (from && to && from > to) return 'วันที่เริ่มต้นต้องไม่เกินวันที่สิ้นสุด'
  return null
}

// ── errors ──

const STATUS_FALLBACK: Record<number, string> = {
  403: 'ผู้ทำรายการไม่มีสิทธิ์ยืนยันเครื่อง POS',
  409: 'ข้อมูลเครื่องเปลี่ยนไปแล้ว กรุณารีเฟรชแล้วตรวจสอบอีกครั้ง',
  503: 'ระบบ POS ยังไม่พร้อมใช้งาน (ยังไม่ได้ติดตั้งตาราง POS)',
}

/**
 * The API's own Thai message verbatim (field error or message, or a plain-string body), else a short
 * Thai line for the statuses the page has to explain, else null.
 */
export function posTerminalErrorMessage(err: unknown): string | null {
  const fromApi = apiErrorMessage(err)
  if (fromApi) return fromApi
  const e = err as HttpErrorResponse | undefined
  if (typeof e?.error === 'string' && e.error.trim()) return e.error
  return STATUS_FALLBACK[e?.status ?? 0] ?? null
}
