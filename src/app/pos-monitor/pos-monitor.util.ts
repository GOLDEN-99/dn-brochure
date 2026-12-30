import { computed, inject, signal, Signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { catchError, map, Observable, of, startWith, switchMap } from 'rxjs';
import { apiErrorMessage } from '../branch-pharmacist/branch-pharmacist.util';
import {
  TPosMonitorBranch,
  TPosMonitorCheck,
  TPosMonitorCheckKey,
  TPosMonitorProgram,
  TPosMonitorRun,
  TPosMonitorScope,
  TPosMonitorState,
  TPosMonitorTab,
  TPosMonitorTransferStatus,
} from './pos-monitor.types';

export const MAX_RANGE_DAYS = 31
export const DEFAULT_RANGE_DAYS = 7

// ── wording ──

type TCheckInfo = { title: string; next: string; tab: TPosMonitorTab | null }

/** What each check is called, what to do when it is open, and which tab shows its rows. */
export const CHECK_INFO: Record<TPosMonitorCheckKey, TCheckInfo> = {
  APP_MIX: { title: 'ขายผ่าน DrugFront', next: 'ถามสาขาว่าสลับโปรแกรมเพราะอะไร แล้วแก้ล็อตหลังปิดยอด', tab: 'usage' },
  LOT_GAP: { title: 'ล็อตไม่ตรงสต๊อก', next: 'ดูแผนแก้ล็อต แล้วให้ IT รันหลังสาขาปิดยอด', tab: 'lots' },
  RECEIPT: { title: 'รับสินค้าผ่าน DrugFront', next: 'ให้สาขาระบุล็อตจากกล่องในหน้ารับสินค้าของ DrugPOS หรือแจ้ง IT', tab: 'receipt' },
  TRANSFER: { title: 'โอนระหว่างสาขา', next: 'ดูใบโอนที่ค้างหรือไม่มีล็อต แล้วทำตามที่บอกในแต่ละใบ', tab: 'transfer' },
  MEMBER_TYPE: { title: 'สมาชิกยังไม่เป็น HUG Club', next: 'ให้ IT ปรับประเภทสมาชิกตามรายการ', tab: 'close' },
  CLOSE: { title: 'เงินสดตอนปิดยอด', next: 'ตรวจใบคืนและบิลที่ขายใหม่กับสาขา', tab: 'close' },
  CRM_SEND: { title: 'ส่งแต้ม LINE CRM', next: 'ให้ IT ตรวจรายการที่ส่งไม่สำเร็จ', tab: 'close' },
  ETAX_SEND: { title: 'ส่ง e-Tax', next: 'ให้สาขาส่งใบกำกับใหม่ หรือแจ้ง IT', tab: 'close' },
  TILL: { title: 'เครื่องถูกปฏิเสธ', next: 'ยืนยันเครื่องที่หน้ายืนยันเครื่อง POS', tab: null },
  OFFLINE: { title: 'บิลออฟไลน์', next: 'ตรวจวันที่ของบิลและเวลาของเครื่อง', tab: null },
}

/** What each transfer status is called and what to do about it. Rules: other-income-api docs/pos-monitor.md. */
export const TRANSFER_INFO: Record<TPosMonitorTransferStatus, { label: string; next: string }> = {
  LOST: { label: 'ปิดใบแล้ว ไม่มีผู้รับ', next: 'นับสินค้าทั้งสองสาขาก่อน แล้วให้ IT ปรับสต๊อก' },
  SENT_TWICE: { label: 'ส่งซ้ำจากสองโปรแกรม', next: 'นับสินค้าทั้งสองสาขาก่อน แล้วให้ IT คืนสต๊อกที่ตัดเกิน' },
  NO_RECEIVER: { label: 'ปลายทางกดรับไม่ได้', next: 'อย่าส่งใบนี้ซ้ำใน DrugFront แจ้ง IT ปิดใบให้' },
  OUT_NO_LOT: { label: 'ส่งออกโดยไม่ตัดล็อต', next: 'ให้ IT ตัดล็อตตามใบโอน' },
  WAIT_LOT: { label: 'รับเข้าแล้ว รอล็อต', next: 'ให้สาขาระบุล็อตจากกล่องในหน้าขอโอนของ DrugPOS หรือแจ้ง IT' },
  IN_TRANSIT: { label: 'ระหว่างทาง', next: 'ถามสาขาปลายทางว่าได้รับของหรือยัง' },
  LOT_FIXED: { label: 'ล็อตตรงแล้ว', next: '' },
  DONE: { label: 'เรียบร้อย', next: '' },
}

const STATE: Record<TPosMonitorState, { label: string; css: string }> = {
  OK: { label: 'ปกติ', css: 'text-bg-success' },
  WARN: { label: 'ควรดู', css: 'text-bg-warning' },
  PROBLEM: { label: 'ต้องแก้', css: 'text-bg-danger' },
  UNKNOWN: { label: 'ตรวจไม่ได้', css: 'text-bg-dark' },
  FIXED: { label: 'แก้แล้ว', css: 'text-bg-secondary' },
  NOT_STARTED: { label: 'ยังไม่เริ่ม', css: 'text-bg-light border' },
}

export const stateLabel = (state: TPosMonitorState) => STATE[state]?.label ?? state
export const stateCss = (state: TPosMonitorState) => STATE[state]?.css ?? 'text-bg-dark'

/** The screen says DrugPOS; the API's name for the program is DrugPOSApp. */
export const programLabel = (program: TPosMonitorProgram) => (program === 'DrugFront' ? 'DrugFront' : 'DrugPOS')

const RANK: Partial<Record<TPosMonitorState, number>> = { PROBLEM: 0, UNKNOWN: 1, WARN: 2 }

/** A check this page does not know yet (a newer API) is left out, so it cannot break the page. */
export const knownChecks = (checks: readonly TPosMonitorCheck[]) => checks.filter(c => c.key in CHECK_INFO)

/** Checks someone has to act on, worst first. One that could not run is among them: it is not OK. */
export function openChecks(checks: readonly TPosMonitorCheck[]): TPosMonitorCheck[] {
  return knownChecks(checks).filter(c => c.state in RANK).sort((a, b) => RANK[a.state]! - RANK[b.state]!)
}

// ── branches ──

export type TZoneGroup = { zone: string; branches: TPosMonitorBranch[] }

/** For the branch picker: zones by code, branches in the order the API gave. A branch with no zone comes last. */
export function groupByZone(branches: readonly TPosMonitorBranch[]): TZoneGroup[] {
  const groups = new Map<string, TZoneGroup>()
  for (const b of branches) {
    const code = b.zoneCode ?? ''
    const group = groups.get(code) ?? { zone: b.zoneName || code || 'ไม่ระบุเขต', branches: [] }
    group.branches.push(b)
    groups.set(code, group)
  }
  return [...groups]
    .sort(([a], [b]) => Number(!a) - Number(!b) || a.localeCompare(b, 'en', { numeric: true }))
    .map(([, group]) => group)
}

// ── dates ──

export function toDayText(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

export function defaultRange(today = new Date()): { from: string; to: string } {
  const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (DEFAULT_RANGE_DAYS - 1))
  return { from: toDayText(from), to: toDayText(today) }
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** The API checks the same; this saves the round trip. */
export function validateRange(from: string, to: string): string | null {
  if (!from || !to) return 'เลือกวันที่ให้ครบ'
  if (![from, to].every(d => DAY.test(d) && !Number.isNaN(Date.parse(d)))) return 'วันที่ไม่ถูกต้อง'
  if (from > to) return 'วันที่เริ่มต้นต้องไม่เกินวันที่สิ้นสุด'
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1
  return days > MAX_RANGE_DAYS ? `เลือกช่วงวันที่ได้ไม่เกิน ${MAX_RANGE_DAYS} วัน` : null
}

// ── timeline ──

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

export type TTimelineBlock = { run: TPosMonitorRun; left: number; width: number }
export type TTimeline = { blocks: TTimelineBlock[]; hours: { label: string; left: number }[] }

/** One day's runs as percentages of the opening hours seen in the data, cut to whole hours. */
export function timeline(runs: readonly TPosMonitorRun[]): TTimeline {
  if (!runs.length) return { blocks: [], hours: [] }
  const start = Math.floor(Math.min(...runs.map(r => minutes(r.fromTime))) / 60)
  const end = Math.max(start + 1, Math.ceil(Math.max(...runs.map(r => minutes(r.toTime))) / 60))
  const at = (m: number) => ((m - start * 60) / ((end - start) * 60)) * 100
  return {
    blocks: runs.map(run => {
      const left = at(minutes(run.fromTime))
      return { run, left, width: at(minutes(run.toTime)) - left }
    }),
    hours: Array.from({ length: end - start + 1 }, (_, i) => ({
      label: `${String(start + i).padStart(2, '0')}:00`,
      left: (i / (end - start)) * 100,
    })),
  }
}

// ── address ──

export type TQueryState = { value: Signal<string>; set: (value: string | null) => void }

/**
 * One query param as page state: '' when absent, null removes it. For filters inside a tab, so setting it
 * replaces the history entry instead of adding one. Call it in an injection context.
 */
export function queryState(name: string): TQueryState {
  const router = inject(Router)
  const route = inject(ActivatedRoute)
  const params = toSignal(route.queryParamMap, { requireSync: true })
  return {
    value: computed(() => params().get(name) ?? ''),
    set: value => void router.navigate([], {
      relativeTo: route, queryParams: { [name]: value }, queryParamsHandling: 'merge', replaceUrl: true,
    }),
  }
}

// ── loading ──

export type TLoad<T> = { data: T | null; error: string; loading: boolean }

/**
 * Loads again whenever the scope changes and drops the answer of the scope before it. The old data is
 * cleared, so one branch's figures never show under another's name. Call it in an injection context.
 */
export function loadOnScope<T>(
  scope: Signal<TPosMonitorScope>,
  fetch: (scope: TPosMonitorScope) => Observable<T>,
): Signal<TLoad<T>> {
  const state = signal<TLoad<T>>({ data: null, error: '', loading: true })
  toObservable(scope).pipe(
    switchMap(s => fetch(s).pipe(
      map((data): TLoad<T> => ({ data, error: '', loading: false })),
      catchError(err => of<TLoad<T>>({ data: null, error: posMonitorErrorMessage(err), loading: false })),
      startWith<TLoad<T>>({ data: null, error: '', loading: true }),
    )),
    takeUntilDestroyed(),
  ).subscribe(next => state.set(next))
  return state.asReadonly()
}

export function posMonitorErrorMessage(err: unknown): string {
  const fromApi = apiErrorMessage(err)
  if (fromApi) return fromApi
  switch ((err as HttpErrorResponse | undefined)?.status) {
    case 403: return 'ไม่มีสิทธิ์ดูหน้าติดตาม POS'
    case 404: return 'API ที่ใช้อยู่ยังไม่มีหน้าติดตาม POS'
    default: return 'โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่'
  }
}
