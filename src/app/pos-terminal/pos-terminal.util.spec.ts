import { HttpErrorResponse } from '@angular/common/http';
import { TPosTerminal } from './pos-terminal.types';
import {
  drugFrontWarning,
  EMPTY_CONFIRM_DRAFT,
  filterTerminals,
  posTerminalErrorMessage,
  stateLabel,
  validateConfirm,
  validateFindingRange,
  validateRejectReason,
} from './pos-terminal.util';

const terminal = (id: number, over: Partial<TPosTerminal> = {}): TPosTerminal => ({
  id, registerNumb: 'REG' + id, regiNo: id, branchCode: '191', branchName: 'สาขา ทดสอบ', terminalDigit: 1,
  posNumber: 'P' + id, offlineReceipt: false, state: 'UNCONFIRMED', validFrom: '2026-12-10T09:00:00',
  openedBy: null, confirmedBy: null, declarationRef: null, note: null, drugFrontRegiStat: '2',
  ...over,
})

const draft = (over: Partial<typeof EMPTY_CONFIRM_DRAFT> = {}) => ({ branchCode: '191', terminalDigit: '1', posNumber: 'P1', declarationRef: '', note: '', ...over })

describe('pos-terminal util', () => {
  it('needs a reject reason of at most 180 characters', () => {
    expect(validateRejectReason('  ')).not.toBeNull()
    expect(validateRejectReason('x'.repeat(181))).toContain('180')
    expect(validateRejectReason(' ' + 'x'.repeat(180) + ' ')).toBeNull()
  })

  it('labels states in Thai and passes an unknown state through', () => {
    expect(stateLabel('UNCONFIRMED')).toBe('รอยืนยัน')
    expect(stateLabel('CONFIRMED')).toBe('ยืนยันแล้ว')
    expect(stateLabel('X')).toBe('X')
  })

  it('warns unless DrugFront approved the machine', () => {
    expect(drugFrontWarning('2')).toBeNull()
    expect(drugFrontWarning(null)).toContain('ไม่มีการลงทะเบียน')
    expect(drugFrontWarning('1')).toContain('ยังไม่อนุมัติ')
  })

  it('searches branch, POS number and register number', () => {
    const rows = [terminal(1), terminal(2, { branchCode: '005', branchName: 'สีลม', posNumber: null })]
    expect(filterTerminals(rows, '').length).toBe(2)
    expect(filterTerminals(rows, ' สีลม ').map(r => r.id)).toEqual([2])
    expect(filterTerminals(rows, 'p1').map(r => r.id)).toEqual([1])
    expect(filterTerminals(rows, 'reg2').map(r => r.id)).toEqual([2])
  })

  it('builds the confirm request from the typed values, trimmed, leaving out empty optional fields', () => {
    const ok = validateConfirm(7, draft({ branchCode: ' 191 ', declarationRef: ' DOC-1 ' }))
    expect(ok).toEqual({ ok: true, request: { id: 7, branchCode: '191', terminalDigit: 1, posNumber: 'P1', declarationRef: 'DOC-1' } })
  })

  it('accepts an empty POS number (till reports none)', () => {
    const r = validateConfirm(7, draft({ posNumber: '' }))
    expect(r.ok && r.request.posNumber).toBe('')
  })

  it('reports each bad field with a Thai message', () => {
    const r = validateConfirm(7, draft({
      branchCode: '', terminalDigit: '0', posNumber: 'x'.repeat(21), declarationRef: 'x'.repeat(101), note: 'x'.repeat(201),
    }))
    expect(r.ok).toBeFalse()
    if (!r.ok) {
      expect(Object.keys(r.errors).sort()).toEqual(['branchCode', 'declarationRef', 'note', 'posNumber', 'terminalDigit'])
      expect(r.errors.terminalDigit).toContain('1-9')
    }
    expect(validateConfirm(7, draft({ branchCode: '1234' })).ok).toBeFalse()
    expect(validateConfirm(7, draft({ terminalDigit: '10' })).ok).toBeFalse()
  })

  it('rejects a findings range that ends before it starts', () => {
    expect(validateFindingRange('2026-12-10', '2026-12-01')).not.toBeNull()
    expect(validateFindingRange('2026-12-01', '2026-12-10')).toBeNull()
    expect(validateFindingRange('', '2026-12-10')).toBeNull()
  })

  it('shows the API message verbatim, else a plain string body, else a status line, else null', () => {
    expect(posTerminalErrorMessage(new HttpErrorResponse({ status: 409, error: { message: 'เครื่องนี้ถูกยืนยันแล้ว' } }))).toBe('เครื่องนี้ถูกยืนยันแล้ว')
    expect(posTerminalErrorMessage(new HttpErrorResponse({ status: 400, error: { message: 'Validation failed', errors: { posNumber: ['POSNumber ไม่ตรง'] } } }))).toBe('POSNumber ไม่ตรง')
    expect(posTerminalErrorMessage(new HttpErrorResponse({ status: 503, error: 'ยังไม่ได้ติดตั้ง POS-TERMINAL.sql' }))).toBe('ยังไม่ได้ติดตั้ง POS-TERMINAL.sql')
    expect(posTerminalErrorMessage(new HttpErrorResponse({ status: 503 }))).toContain('ยังไม่พร้อม')
    expect(posTerminalErrorMessage(new HttpErrorResponse({ status: 403 }))).toContain('ไม่มีสิทธิ์')
    expect(posTerminalErrorMessage(new HttpErrorResponse({ status: 500 }))).toBeNull()
  })
})
