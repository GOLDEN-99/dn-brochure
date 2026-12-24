import { convertToParamMap } from '@angular/router';
import {
  defaultPoEmailFilter,
  filterFromQuery,
  filterToApiParams,
  filterToQuery,
  isWaitingApproval,
  PO_APPROVAL_LABEL,
  PO_ORDER_STAT_LABEL,
  sentLabel,
  wasEmailed,
} from './po-email.util';

const TODAY = new Date(2026, 11, 11)

describe('po-email.util', () => {
  it('default filter is both companies, the 30 days ending today, unsent', () => {
    expect(defaultPoEmailFilter(TODAY)).toEqual({
      compType: '', from: '2026-11-12', to: '2026-12-11', compCode: '', state: 'unsent',
    })
  })

  it('default range crosses a year end', () => {
    expect(defaultPoEmailFilter(new Date(2027, 0, 5)).from).toBe('2026-12-07')
  })

  it('reads a full query', () => {
    const q = convertToParamMap({ compType: 'DN', from: '2026-12-01', to: '2026-12-05', compCode: ' 123 ', state: 'all', emplCode: '4065' })
    expect(filterFromQuery(q, TODAY)).toEqual({ compType: 'DN', from: '2026-12-01', to: '2026-12-05', compCode: '123', state: 'all' })
  })

  it('falls back to the default for missing or invalid values', () => {
    const def = defaultPoEmailFilter(TODAY)
    expect(filterFromQuery(convertToParamMap({}), TODAY)).toEqual(def)
    const bad = convertToParamMap({ compType: 'XX', from: '2026-02-30', to: 'tomorrow', state: 'nope' })
    expect(filterFromQuery(bad, TODAY)).toEqual(def)
  })

  it('drops empty values when writing the query, and round-trips', () => {
    const def = defaultPoEmailFilter(TODAY)
    expect(filterToQuery({ ...def, compCode: '  ' })).toEqual({ compType: null, from: '2026-11-12', to: '2026-12-11', compCode: null, state: 'unsent' })
    const f = { ...def, compType: 'HU' as const, compCode: 'A1', state: 'sent' as const }
    const written = Object.fromEntries(Object.entries(filterToQuery(f)).filter(([, v]) => v !== null)) as Record<string, string>
    expect(filterFromQuery(convertToParamMap(written), TODAY)).toEqual(f)
  })

  it('builds API params without empty keys', () => {
    expect(filterToApiParams(defaultPoEmailFilter(TODAY))).toEqual({ from: '2026-11-12', to: '2026-12-11', state: 'unsent' })
    expect(filterToApiParams({ ...defaultPoEmailFilter(TODAY), compType: 'DN', compCode: ' 77 ' }))
      .toEqual({ compType: 'DN', from: '2026-11-12', to: '2026-12-11', compCode: '77', state: 'unsent' })
  })

  it('has the Thai labels', () => {
    expect(PO_APPROVAL_LABEL).toEqual({ ready: 'พร้อมส่ง', waitCheck: 'รอตรวจสอบ', waitApprove: 'รออนุมัติ' })
    expect(PO_ORDER_STAT_LABEL).toEqual({ '1': 'เปิด/รอส่ง', '2': 'รับบางส่วน' })
    expect([true, false, null].map(emailSent => sentLabel({ emailSent }))).toEqual(['ส่งแล้ว', 'ยังไม่ส่ง', 'ไม่ได้บันทึก (DN)'])
    // a send from this page wins, DN included; a test send says so
    const last = { at: '2026-12-24T11:33:28', by: '2678', count: 1 }
    expect(sentLabel({ emailSent: null, lastSend: { ...last, mode: 'live' } })).toBe('ส่งแล้ว')
    expect(sentLabel({ emailSent: false, lastSend: { ...last, mode: 'redirect' } })).toBe('ส่งทดสอบแล้ว')
  })

  it('marks only non-ready approvals as waiting', () => {
    expect((['ready', 'waitCheck', 'waitApprove'] as const).map(approval => isWaitingApproval({ approval })))
      .toEqual([false, true, true])
  })

  it('treats only an HU PO with emailSent true as already e-mailed', () => {
    expect([true, false, null].map(emailSent => wasEmailed({ emailSent }))).toEqual([true, false, false])
    expect(wasEmailed({ emailSent: null, lastSend: { at: '2026-12-24T11:33:28', by: '2678', mode: 'live', count: 1 } })).toBeTrue()
  })
})
