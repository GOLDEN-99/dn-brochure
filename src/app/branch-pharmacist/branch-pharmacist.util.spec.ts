import { HttpErrorResponse } from '@angular/common/http';
import { TBranchFilter, TBranchPharmacist, TPharmacistCandidate, TPharmacistFilter } from './branch-pharmacist.types';
import { apiErrorMessage, CANDIDATE_PAGE_SIZE, filterBranches, filterPharmacists, isPharmacistLicenceNo, isReady, pageOf, pharmacistLicenceDigits, PHARMACIST_PAGE_SIZE, searchCandidates, summarize, summarizePharmacists } from './branch-pharmacist.util';

const branch = (code: string, over: Partial<TBranchPharmacist> = {}): TBranchPharmacist => ({
  branchCode: code, branchName: 'สาขา ' + code, isGpp: false,
  licenceNo: null, licenceUpdatedBy: null, licenceUpdatedAt: null,
  assignmentId: null, pharmacistCode: null, pharmacistName: null, pharmacistEligible: null, pharmacistLicenceNo: null,
  assignedAt: null, assignedBy: null,
  ...over,
})

const assigned = { assignmentId: 1, pharmacistCode: '2001', pharmacistName: 'ภญ. สมศรี', pharmacistEligible: true }

const BRANCHES = [
  branch('1', { licenceNo: 'ขย.1/2569', ...assigned }),                              // ready
  branch('2', { licenceNo: 'ขย.2/2569' }),                                            // no pharmacist
  branch('3', { ...assigned, pharmacistCode: '2002', pharmacistName: 'ภก. สมชาย' }), // no licence
  branch('4', { licenceNo: 'ขย.4/2569', ...assigned, pharmacistEligible: false }),   // pharmacist left
]

describe('branch-pharmacist util', () => {
  it('counts a branch as ready only with a licence and an eligible pharmacist', () => {
    expect(BRANCHES.map(isReady)).toEqual([true, false, false, false])
    expect(summarize(BRANCHES)).toEqual({ total: 4, ready: 1, noPharmacist: 1, noLicence: 1, review: 1 })
  })

  it('filters by gap', () => {
    const codes = (f: TBranchFilter) => filterBranches(BRANCHES, '', f).map(b => b.branchCode)
    expect(codes('all')).toEqual(['1', '2', '3', '4'])
    expect(codes('incomplete')).toEqual(['2', '3', '4'])
    expect(codes('noPharmacist')).toEqual(['2'])
    expect(codes('noLicence')).toEqual(['3'])
    expect(codes('review')).toEqual(['4'])
  })

  it('searches branch, licence and pharmacist text, within the active filter', () => {
    expect(filterBranches(BRANCHES, ' สมชาย ', 'all').map(b => b.branchCode)).toEqual(['3'])
    expect(filterBranches(BRANCHES, 'ขย.4', 'all').map(b => b.branchCode)).toEqual(['4'])
    expect(filterBranches(BRANCHES, '2001', 'incomplete').map(b => b.branchCode)).toEqual(['4'])
  })

  it('pages the picker and leaves out the pharmacist already at the branch', () => {
    const candidates: TPharmacistCandidate[] = Array.from({ length: 30 }, (_, i) => ({
      emplCode: String(3000 + i), emplName: 'เภสัช ' + i, emplGroupCode: 6, homeBranchCode: null, activeBranchCount: 0,
      licenceNo: null, licenceUpdatedBy: null, licenceUpdatedAt: null,
    }))
    const all = searchCandidates(candidates, '', '3000')
    expect(all.total).toBe(29)
    expect(all.rows.length).toBe(CANDIDATE_PAGE_SIZE)
    expect(all.rows[0].emplCode).toBe('3001')
    expect(searchCandidates(candidates, '3029', null).rows.map(c => c.emplCode)).toEqual(['3029'])
    expect(searchCandidates(candidates, 'เภสัช 7', null).total).toBe(1)
  })

  it('prefers the per-field message of a 400, then the message of a 404', () => {
    const bad = new HttpErrorResponse({ status: 400, error: { message: 'Validation failed', errors: { pharmacistCode: ['ไม่ได้อยู่ในกลุ่มเภสัชกร'] } } })
    const missing = new HttpErrorResponse({ status: 404, error: { message: 'ไม่พบสาขา 999' } })
    expect(apiErrorMessage(bad)).toBe('ไม่ได้อยู่ในกลุ่มเภสัชกร')
    expect(apiErrorMessage(missing)).toBe('ไม่พบสาขา 999')
    expect(apiErrorMessage(new HttpErrorResponse({ status: 0 }))).toBeNull()
    expect(apiErrorMessage(new HttpErrorResponse({ status: 400, error: { message: 'Validation failed' } }))).toBeNull()
  })
})

const pharmacist = (code: string, over: Partial<TPharmacistCandidate> = {}): TPharmacistCandidate => ({
  emplCode: code, emplName: 'เภสัช ' + code, emplGroupCode: 6, homeBranchCode: null, activeBranchCount: 0,
  licenceNo: null, licenceUpdatedBy: null, licenceUpdatedAt: null,
  ...over,
})

const PHARMACISTS = [
  pharmacist('3001', { licenceNo: '12345', activeBranchCount: 1 }),
  pharmacist('3002', { licenceNo: '67890' }),
  pharmacist('3003', { activeBranchCount: 2 }),
  pharmacist('3004'),
]

describe('pharmacist licence util', () => {
  it('summarizes licence coverage and assignments', () => {
    expect(summarizePharmacists(PHARMACISTS)).toEqual({ total: 4, noLicence: 2, hasLicence: 2, assigned: 2 })
  })

  it('filters by licence state and assignment', () => {
    const codes = (f: TPharmacistFilter) => filterPharmacists(PHARMACISTS, '', f).map(r => r.emplCode)
    expect(codes('all')).toEqual(['3001', '3002', '3003', '3004'])
    expect(codes('noLicence')).toEqual(['3003', '3004'])
    expect(codes('hasLicence')).toEqual(['3001', '3002'])
    expect(codes('assigned')).toEqual(['3001', '3003'])
  })

  it('searches code, name and licence number within the filter', () => {
    expect(filterPharmacists(PHARMACISTS, ' 67890 ', 'all').map(r => r.emplCode)).toEqual(['3002'])
    expect(filterPharmacists(PHARMACISTS, 'เภสัช 3003', 'all').map(r => r.emplCode)).toEqual(['3003'])
    expect(filterPharmacists(PHARMACISTS, '300', 'noLicence').map(r => r.emplCode)).toEqual(['3003', '3004'])
  })

  it('pages rows and clamps an out-of-range page', () => {
    const rows = Array.from({ length: 120 }, (_, i) => i)
    const second = pageOf(rows, 1)
    expect(second).toEqual(jasmine.objectContaining({ page: 1, pageCount: 3, total: 120, from: 51, to: 100 }))
    expect(second.rows.length).toBe(PHARMACIST_PAGE_SIZE)
    expect(pageOf(rows, 99)).toEqual(jasmine.objectContaining({ page: 2, from: 101, to: 120 }))
    expect(pageOf(rows, -3).from).toBe(1)
    expect(pageOf([], 0)).toEqual(jasmine.objectContaining({ page: 0, pageCount: 1, from: 0, to: 0 }))
  })

  it('accepts a pharmacist licence of exactly five ASCII digits, leading zeros kept', () => {
    expect(isPharmacistLicenceNo('12345')).toBeTrue()
    expect(isPharmacistLicenceNo('00123')).toBeTrue()
    for (const bad of ['', '1234', '123456', 'ภ.12345', '12 34', '1234a', '๑๒๓๔๕']) {
      expect(isPharmacistLicenceNo(bad)).withContext(bad).toBeFalse()
    }
  })

  it('keeps only the first five ASCII digits of what was typed or pasted', () => {
    expect(pharmacistLicenceDigits('ภ.12345')).toBe('12345')
    expect(pharmacistLicenceDigits('12 3a4-56789')).toBe('12345')
    expect(pharmacistLicenceDigits('๑๒๓')).toBe('')
  })
})
