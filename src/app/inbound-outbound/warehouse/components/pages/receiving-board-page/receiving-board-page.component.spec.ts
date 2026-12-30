import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { OtherIncomeEmplAuthService } from '../../../../../other-income/shared/services/other-income-empl-auth.service';
import { ToastService } from '../../../../../service/toast/toast.service';
import { ReceivingApiService } from '../../../services/receiving-api.service';
import { TGateBoard, TReceivingBoard, TReceivingConfig, TVisit } from '../../../../shared/types/receiving.type';
import { ReceivingBoardPageComponent } from './receiving-board-page.component';

const visit = (id: number, over: Partial<TVisit> = {}): TVisit => ({
  id, warehouseCode: 'BMS', visitDate: '2026-11-25', queueNo: id, source: 'WALK_IN', status: 'WAITING',
  supplierName: 'ผู้ส่ง ' + id, compCode: null, compType: null, carriesDn: true, carriesHu: false,
  billCount: 3, sizeClass: 'M', units: 1, windowId: null, windowLabel: null, punctuality: null,
  hasPriority: false, queuePosition: null, truckPlate: null, driverPhone: null, note: null,
  gateId: null, gateName: null, arrivedAt: '2026-11-25T10:00:00', calledAt: null, finishedAt: null,
  waitMinutes: 12, unloadMinutes: null, cancelReason: null, orders: [],
  ...over,
})

const gate = (id: number, unloading: TVisit[] = []): TGateBoard =>
  ({ id, gateName: String(id), isActive: true, unloading })

const CONFIG: TReceivingConfig = {
  settings: {
    warehouseCode: 'BMS', warehouseName: 'คลังบุญมีทรัพย์', sizeMMinBills: 2, sizeLMinBills: 6, sizeLUnits: 2,
    onTimeToleranceMinutes: 30, busyTruckThreshold: 5,
  },
  gates: [],
  windows: [{ id: 1, startMinute: 600, endMinute: 720, label: '10:00–12:00', capacityUnits: 6, isActive: true }],
}

const board = (over: Partial<TReceivingBoard> = {}): TReceivingBoard => ({
  warehouseCode: 'BMS', visitDate: '2026-11-25', serverNow: '2026-11-25T10:12:00',
  summary: { booked: 1, waiting: 2, unloading: 1, done: 0, cancelled: 0, isBusy: false },
  queue: [
    visit(2, { source: 'BOOKED', punctuality: 'ON_TIME', hasPriority: true, queuePosition: 1, windowLabel: '10:00–12:00' }),
    visit(1, { queuePosition: 2 }),
  ],
  gates: [gate(7), gate(8, [visit(3, { status: 'UNLOADING', gateId: 8, gateName: '8', unloadMinutes: 20 })])],
  expected: [visit(4, { source: 'BOOKED', status: 'BOOKED', queueNo: null, billCount: 5, windowLabel: '13:00–15:00' })],
  done: [],
  cancelled: [],
  ...over,
})

describe('ReceivingBoardPageComponent', () => {
  let fixture: ComponentFixture<ReceivingBoardPageComponent>
  let component: ReceivingBoardPageComponent
  let api: jasmine.SpyObj<ReceivingApiService>
  let toast: jasmine.SpyObj<ToastService>

  const create = async (data: TReceivingBoard = board()) => {
    api = jasmine.createSpyObj<ReceivingApiService>('ReceivingApiService',
      ['getConfig', 'getBoard', 'checkInWalkIn', 'checkInBooked', 'assignGate', 'finish', 'finishTime', 'cancel', 'searchSuppliers'])
    api.getConfig.and.returnValue(of(CONFIG))
    api.getBoard.and.returnValue(of(data))
    api.searchSuppliers.and.returnValue(of([]))
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'danger'])

    await TestBed.configureTestingModule({
      imports: [ReceivingBoardPageComponent],
      providers: [
        provideRouter([]),
        { provide: ReceivingApiService, useValue: api },
        { provide: ToastService, useValue: toast },
        { provide: OtherIncomeEmplAuthService, useValue: { employee: signal({ emplCode: '4065', emplName: 'ผู้ทดสอบ' }) } },
      ],
    }).compileComponents()

    fixture = TestBed.createComponent(ReceivingBoardPageComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  }

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? ''

  it('loads config and board and renders the queue in the order the API sent', async () => {
    await create()

    expect(api.getConfig).toHaveBeenCalledWith('BMS')
    expect(api.getBoard).toHaveBeenCalledWith('BMS')
    const names = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.receiving-board__next, .list-group-item'))
      .map(el => el.textContent ?? '')
    expect(text()).toContain('คิวรับสินค้า คลังบุญมีทรัพย์')
    expect(text().indexOf('ผู้ส่ง 2')).toBeLessThan(text().indexOf('ผู้ส่ง 1'))
    expect(text()).toContain('จอง · ตรงเวลา')
    expect(names.length).toBeGreaterThan(0)
  })

  it('links to the print page', async () => {
    await create()

    const link = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="print-link"]')!
    expect(link.getAttribute('href')).toContain('print')
  })

  it('splits gates into free and occupied', async () => {
    await create()

    expect(component.free().map(g => g.id)).toEqual([7])
    expect(component.occupied().map(g => g.id)).toEqual([8])
  })

  it('shows the busy warning only when the API flags it', async () => {
    await create()
    expect(text()).not.toContain('เวลารอจะเริ่มยาว')

    await TestBed.resetTestingModule()
    await create(board({ summary: { booked: 0, waiting: 4, unloading: 1, done: 0, cancelled: 0, isBusy: true } }))
    expect(text()).toContain('เวลารอจะเริ่มยาว')
  })

  it('shows an error and no board when the board fails to load', async () => {
    api = jasmine.createSpyObj<ReceivingApiService>('ReceivingApiService', ['getConfig', 'getBoard', 'searchSuppliers'])
    api.getConfig.and.returnValue(of(CONFIG))
    api.getBoard.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })))
    await TestBed.configureTestingModule({
      imports: [ReceivingBoardPageComponent],
      providers: [
        provideRouter([]),
        { provide: ReceivingApiService, useValue: api },
        { provide: ToastService, useValue: jasmine.createSpyObj<ToastService>('ToastService', ['success', 'danger']) },
        { provide: OtherIncomeEmplAuthService, useValue: { employee: signal(null) } },
      ],
    }).compileComponents()
    fixture = TestBed.createComponent(ReceivingBoardPageComponent)
    fixture.detectChanges()

    expect(text()).toContain('โหลดคิวรับสินค้าไม่สำเร็จ')
    expect(fixture.componentInstance.board()).toBeNull()
  })

  it('checks a walk-in in with the warehouse and the employee, then reloads', async () => {
    await create()
    api.checkInWalkIn.and.returnValue(of(visit(9, { queueNo: 9 })))

    component.checkInWalkIn({
      supplierName: 'DKSH', compCode: null, compType: null, carriesDn: true, carriesHu: false,
      billCount: 4, truckPlate: null, driverPhone: null, note: null, orders: [],
    })

    expect(api.checkInWalkIn).toHaveBeenCalledWith(jasmine.objectContaining({
      warehouseCode: 'BMS', checkedInBy: '4065', supplierName: 'DKSH', billCount: 4,
    }))
    expect(toast.success).toHaveBeenCalled()
    expect(api.getBoard).toHaveBeenCalledTimes(2)
    expect(component.busy()).toBeFalse()
  })

  it('checks a booked truck in with the typed bill count, defaulting to the booked estimate', async () => {
    await create()
    api.checkInBooked.and.returnValue(of(visit(4, { queueNo: 5 })))
    const booked = component.board()!.expected[0]

    expect(component.arrivalBillsOf(booked)).toBe('5')
    component.setArrivalBills(booked, '8')
    component.checkInBooked(booked)

    expect(api.checkInBooked).toHaveBeenCalledWith(4, { billCount: 8, truckPlate: null, checkedInBy: '4065' })
  })

  it('refuses a booked check-in with a bad bill count without calling the API', async () => {
    await create()
    const booked = component.board()!.expected[0]

    component.setArrivalBills(booked, '0')
    component.checkInBooked(booked)

    expect(api.checkInBooked).not.toHaveBeenCalled()
    expect(toast.danger).toHaveBeenCalled()
  })

  it('sends a truck to a free gate in one click', async () => {
    await create()
    api.assignGate.and.returnValue(of(visit(2, { gateName: '7' })))
    const next = component.board()!.queue[0]

    component.assignGate(next, component.free()[0])

    expect(api.assignGate).toHaveBeenCalledWith(2, 7, false)
  })

  it('needs a second click to double up an occupied gate, and then forces it', async () => {
    await create()
    api.assignGate.and.returnValue(of(visit(2, { gateName: '8' })))
    const next = component.board()!.queue[0]
    const occupied = component.occupied()[0]

    component.assignGate(next, occupied)
    expect(api.assignGate).not.toHaveBeenCalled()
    expect(component.isDoubleArmed(next, occupied)).toBeTrue()

    component.assignGate(next, occupied)
    expect(api.assignGate).toHaveBeenCalledWith(2, 8, true)
    expect(component.armed()).toBeNull()
  })

  it('releases a truck', async () => {
    await create()
    api.finish.and.returnValue(of(visit(3, { status: 'DONE' })))

    component.finish(component.board()!.gates[1].unloading[0])

    expect(api.finish).toHaveBeenCalledWith(3)
  })

  it('cancels on the second click only', async () => {
    await create()
    api.cancel.and.returnValue(of(visit(1, { status: 'CANCELLED' })))
    const waiting = component.board()!.queue[1]

    component.cancel(waiting, 'WAITING')
    expect(api.cancel).not.toHaveBeenCalled()
    expect(component.isCancelArmed(waiting, 'WAITING')).toBeTrue()

    component.cancel(waiting, 'WAITING')
    expect(api.cancel.calls.allArgs() as unknown as unknown[][]).toEqual([[1, null, 'WAITING']])
  })

  it('shows the API refusal and still reloads the board', async () => {
    await create()
    api.assignGate.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 409, error: { error: 'คิวนี้ถูกแก้ไขแล้ว' },
    })))

    component.assignGate(component.board()!.queue[0], component.free()[0])

    expect(toast.danger).toHaveBeenCalledWith('คิวนี้ถูกแก้ไขแล้ว')
    expect(api.getBoard).toHaveBeenCalledTimes(2)
    expect(component.busy()).toBeFalse()
  })

  describe('cancel sends the status on screen', () => {
    const cancelButton = (supplier: string) => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('li'))
      .find(li => li.textContent!.includes(supplier))!
      .querySelectorAll('button')
    const clickCancel = (supplier: string) => {
      Array.from(cancelButton(supplier)).find(b => b.textContent!.includes('ยกเลิก'))!.click()
      fixture.detectChanges()
    }

    for (const [list, supplier, id, status] of [
      ['booked, not arrived', 'ผู้ส่ง 4', 4, 'BOOKED'],
      ['queue', 'ผู้ส่ง 1', 1, 'WAITING'],
    ] as const) {
      it(`sends ${status} for a truck in the ${list} list`, async () => {
        await create()
        api.cancel.and.returnValue(of(visit(id, { status: 'CANCELLED' })))

        clickCancel(supplier)
        clickCancel(supplier)

        expect(api.cancel.calls.allArgs() as unknown as unknown[][]).toEqual([[id, null, status]])
      })
    }

    it('asks again when the truck checked in elsewhere between the two clicks', async () => {
      await create()
      api.cancel.and.returnValue(of(visit(4, { status: 'CANCELLED' })))
      clickCancel('ผู้ส่ง 4')

      api.getBoard.and.returnValue(of(board({ expected: [], queue: [visit(4, { source: 'BOOKED', queuePosition: 1 })] })))
      component.load(true)
      fixture.detectChanges()
      clickCancel('ผู้ส่ง 4')

      expect(api.cancel).not.toHaveBeenCalled()
    })

    it('shows the server text of VISIT_CHANGED and reloads', async () => {
      await create()
      api.cancel.and.returnValue(throwError(() => new HttpErrorResponse({
        status: 409, error: { error: 'รถคันนี้เช็คอินแล้ว', code: 'VISIT_CHANGED' },
      })))

      clickCancel('ผู้ส่ง 4')
      clickCancel('ผู้ส่ง 4')

      expect(toast.danger).toHaveBeenCalledOnceWith('รถคันนี้เช็คอินแล้ว')
      expect(api.getBoard).toHaveBeenCalledTimes(2)
    })
  })

  describe('check-in the server could not save', () => {
    for (const [status, code, message] of [
      [503, 'BUSY_RETRY', 'ระบบกำลังบันทึกรายการอื่นอยู่ กรุณาลองอีกครั้ง'],
      [500, 'INTERNAL', 'เกิดข้อผิดพลาดในระบบ กรุณาลองอีกครั้ง'],
    ] as const) {
      const failure = () => throwError(() => new HttpErrorResponse({ status, error: { error: message, code } }))

      it(`${code}: keeps the booked truck's bill count and can be pressed again`, async () => {
        await create()
        api.checkInBooked.and.returnValue(failure())
        const booked = component.board()!.expected[0]
        component.setArrivalBills(booked, '8')

        component.checkInBooked(booked)
        fixture.detectChanges()

        expect(toast.danger).toHaveBeenCalledOnceWith(message)
        const row = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="expected-truck"]')!
        expect(row.querySelector('input')!.value).toBe('8')
        expect(row.querySelector('button')!.disabled).toBeFalse()
      })

      it(`${code}: keeps the walk-in form filled and can be pressed again`, async () => {
        await create()
        api.checkInWalkIn.and.returnValue(failure())
        const root = fixture.nativeElement as HTMLElement
        const name = root.querySelector<HTMLInputElement>('#walkin-supplier')!
        name.value = 'DKSH'
        name.dispatchEvent(new Event('input'))
        root.querySelector<HTMLInputElement>('#walkin-dn')!.click()
        const submit = root.querySelector<HTMLButtonElement>('receiving-walk-in-check-in-form button[type="submit"]')!

        submit.click()
        fixture.detectChanges()

        expect(toast.danger).toHaveBeenCalledOnceWith(message)
        expect(name.value).toBe('DKSH')
        expect(submit.disabled).toBeFalse()
      })
    }
  })

  describe('expected trucks', () => {
    const booked = (id: number, over: object) =>
      visit(id, { source: 'BOOKED', status: 'BOOKED', queueNo: null, supplierName: 'DKSH', windowLabel: '13:00–15:00', ...over })
    const rows = () => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="expected-truck"]'))
      .map(e => e.textContent!.replace(/\s+/g, ' '))

    it('tells two bookings of one supplier in one window apart', async () => {
      await create(board({ expected: [
        booked(4, {
          orders: [{ compType: 'HU', orderNumb: 'PO1' }, { compType: 'DN', orderNumb: 'D7' }],
          sizeClass: 'L', note: 'ส่งยาเย็น', createdBy: '4065',
        }),
        booked(5, { orders: [{ compType: 'HU', orderNumb: 'PO2' }], sizeClass: 'S', createdBy: null }),
      ] }))

      const [first, second] = rows()
      expect(first).toContain('HU PO1')
      expect(first).toContain('DN D7')
      expect(first).toContain('ขนาดงาน ใหญ่')
      expect(first).toContain('ส่งยาเย็น')
      expect(first).toContain('จองโดย 4065')
      expect(second).toContain('HU PO2')
      expect(second).toContain('ขนาดงาน เล็ก')
      expect(second).not.toContain('จองโดย')
    })

    it('says nothing about who booked when an old API omits it', async () => {
      await create(board({ expected: [booked(4, {})] }))
      expect(rows()[0]).not.toContain('จองโดย')
    })
  })

  describe('refusal text', () => {
    const refusal = async (message: string) => {
      await create()
      api.assignGate.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { error: message } })))
      component.assignGate(component.board()!.queue[0], component.free()[0])
      return toast.danger.calls.mostRecent().args[0] as string
    }

    for (const [english, thai] of [
      ['visit is UNLOADING, only a WAITING visit can be sent to a gate', 'ไม่ได้รอเรียกแล้ว'],
      ['gate 7 already has a truck; send force=true to double up', 'ประตู 7 มีรถอยู่แล้ว'],
      ['visit was changed by someone else; reload the board', 'มีผู้อื่นแก้ไข'],
    ]) {
      it(`shows Thai for the old API text "${english}"`, async () => {
        const shown = await refusal(english)
        expect(shown).toContain(thai)
        expect(shown).not.toMatch(/visit|gate|force/)
      })
    }

    it('passes any other server text through', async () => {
      expect(await refusal('ประตูนี้ปิดอยู่')).toBe('ประตูนี้ปิดอยู่')
    })

    it('after GATE_BUSY on a free gate, the reloaded board asks for confirmation and does not force', async () => {
      await create()
      api.assignGate.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { error: 'ประตูนี้มีรถแล้ว', code: 'GATE_BUSY' } })))
      api.getBoard.and.returnValue(of(board({ gates: [gate(7, [visit(9, { status: 'UNLOADING', gateId: 7 })])] })))
      component.assignGate(component.board()!.queue[0], component.free()[0])

      component.assignGate(component.board()!.queue[0], component.occupied()[0])

      expect(api.assignGate).toHaveBeenCalledTimes(1)
      expect(component.isDoubleArmed(component.board()!.queue[0], component.occupied()[0])).toBeTrue()
    })
  })

  describe('typed release time', () => {
    const unloading = () => board({
      gates: [gate(8, [visit(3, { status: 'UNLOADING', gateId: 8, gateName: '8', calledAt: '2026-11-25T10:00:00' })])],
      done: [visit(5, { status: 'DONE', calledAt: '2026-11-25T09:00:00', finishedAt: '2026-11-25T09:45:00' })],
    })
    const root = () => fixture.nativeElement as HTMLElement
    const press = (label: string) => {
      Array.from(root().querySelectorAll('button')).find(b => b.textContent!.trim() === label)!.click()
      fixture.detectChanges()
    }
    const editors = () => root().querySelectorAll('[data-testid="release-editor"]')
    const input = () => editors()[0].querySelector('input')!
    const type = (time: string) => {
      input().value = time
      input().dispatchEvent(new Event('input'))
      fixture.detectChanges()
    }
    const showDone = () => {
      component.showDone.set(true)
      fixture.detectChanges()
    }

    beforeEach(() => jasmine.clock().install().mockDate(new Date(2026, 10, 25, 12, 30)))
    afterEach(() => jasmine.clock().uninstall())

    it('defaults to now and sends the typed time with the staff code', async () => {
      await create(unloading())
      api.finish.and.returnValue(of(visit(3, { status: 'DONE' })))
      press('ระบุเวลาออก')
      expect(input().value).toBe('12:30')

      type('11:15')
      press('ยืนยัน')

      expect(api.finish).toHaveBeenCalledOnceWith(3, { finishedAt: '2026-11-25T11:15', by: '4065' })
      expect(editors().length).toBe(0)
      expect(api.getBoard).toHaveBeenCalledTimes(2)
    })

    it('corrects a finished truck through finish-time, starting from its release time', async () => {
      await create(unloading())
      api.finishTime.and.returnValue(of(visit(5, { status: 'DONE' })))
      showDone()
      press('แก้เวลาออก')
      expect(input().value).toBe('09:45')

      type('09:30')
      press('ยืนยัน')

      expect(api.finishTime).toHaveBeenCalledOnceWith(5, { finishedAt: '2026-11-25T09:30', by: '4065' })
      expect(api.finish).not.toHaveBeenCalled()
      expect(editors().length).toBe(0)
    })

    for (const [time, message] of [['09:59', 'ไม่ก่อนเวลาที่เรียกเข้าประตู'], ['12:31', 'ไม่เกินเวลาปัจจุบัน']]) {
      it(`refuses ${time} without calling the API`, async () => {
        await create(unloading())
        press('ระบุเวลาออก')

        type(time)
        press('ยืนยัน')

        expect(editors()[0].textContent).toContain(message)
        expect(api.finish).not.toHaveBeenCalled()
      })
    }

    it('shows the server refusal as sent and keeps the typed time', async () => {
      await create(unloading())
      api.finish.and.returnValue(throwError(() => new HttpErrorResponse({ status: 400, error: { error: 'เวลาออกอยู่ในอนาคต' } })))
      press('ระบุเวลาออก')

      type('11:00')
      press('ยืนยัน')

      expect(toast.danger).toHaveBeenCalledOnceWith('เวลาออกอยู่ในอนาคต')
      expect(input().value).toBe('11:00')
      expect(api.getBoard).toHaveBeenCalledTimes(2)
    })

    it('has one editor open at a time', async () => {
      await create(unloading())
      showDone()

      press('ระบุเวลาออก')
      press('แก้เวลาออก')

      expect(editors().length).toBe(1)
      expect(input().value).toBe('09:45')
      press('ปิด')
      expect(editors().length).toBe(0)
    })

    it('marks an edited release time in the finished list only', async () => {
      await create(board({ done: [
        visit(5, { status: 'DONE', finishedAt: '2026-11-25T09:45:00', finishEditedBy: '4065', finishEditedAt: '2026-11-25T12:00:00' }),
        visit(6, { status: 'DONE', finishedAt: '2026-11-25T09:50:00', finishEditedBy: null }),
      ] }))
      showDone()

      expect(text().match(/แก้ไขเวลาโดย/g)?.length).toBe(1)
      expect(text()).toContain('แก้ไขเวลาโดย 4065')
    })
  })

  describe('trucks left from earlier days', () => {
    const left = (over: Partial<TVisit> = {}) => visit(21, {
      status: 'UNLOADING', visitDate: '2026-11-23T00:00:00', supplierName: 'DKSH', gateId: 8, gateName: '8',
      calledAt: '2026-11-23T15:20:00', orders: [{ compType: 'HU', orderNumb: 'PO1' }, { compType: 'DN', orderNumb: 'D7' }],
      ...over,
    })
    const root = () => fixture.nativeElement as HTMLElement
    const section = () => root().querySelector('[data-testid="left-open"]')
    const rows = () => Array.from(root().querySelectorAll('[data-testid="left-open-truck"]'))
    const press = (label: string) => {
      Array.from(section()!.querySelectorAll('button')).find(b => b.textContent!.trim() === label)!.click()
      fixture.detectChanges()
    }
    const field = (type: 'date' | 'time') => section()!.querySelector<HTMLInputElement>(`input[type="${type}"]`)!
    const type = (kind: 'date' | 'time', value: string) => {
      field(kind).value = value
      field(kind).dispatchEvent(new Event('input'))
      fixture.detectChanges()
    }

    beforeEach(() => jasmine.clock().install().mockDate(new Date(2026, 10, 25, 12, 30)))
    afterEach(() => jasmine.clock().uninstall())

    for (const [name, leftOpen] of [['missing', undefined], ['empty', [] as TVisit[]]] as const) {
      it(`shows no section when the list is ${name}`, async () => {
        await create(board({ leftOpen }))

        expect(section()).toBeNull()
        expect(text()).not.toContain('ค้างจากวันก่อน')
      })
    }

    it('lists each truck above the queue with its date, gate, POs and call time, in the order sent', async () => {
      await create(board({ leftOpen: [left(), left({ id: 22, supplierName: 'Zuellig', visitDate: '2026-11-24' })] }))

      expect(section()!.textContent).toContain('รายการค้างจากวันก่อน (2)')
      expect(section()!.querySelector('h2')!.textContent).toBe('รถยังไม่ได้ปล่อย')
      const first = rows()[0].textContent!.replace(/\s+/g, ' ')
      for (const part of ['23/11/2569', 'DKSH', 'ประตู 8', 'เรียกเข้า 15:20', 'HU PO1', 'DN D7']) expect(first).toContain(part)
      expect(rows()[1].textContent).toContain('Zuellig')
      expect(text().indexOf('รายการค้างจากวันก่อน')).toBeLessThan(text().indexOf('คิวรอเรียก'))
    })

    it('offers only the typed release, never the one-press one', async () => {
      await create(board({ leftOpen: [left()] }))

      const buttons = Array.from(section()!.querySelectorAll('button'))
      expect(buttons.map(b => b.textContent!.trim())).toEqual(['ระบุเวลาออก'])
      expect(buttons[0].getAttribute('aria-label')).toBe('ระบุเวลาออกของ DKSH')
    })

    it('opens with the visit date, an empty time and the range from the call to today', async () => {
      await create(board({ leftOpen: [left()] }))

      press('ระบุเวลาออก')

      expect(field('date').value).toBe('2026-11-23')
      expect(field('date').min).toBe('2026-11-23')
      expect(field('date').max).toBe('2026-11-25')
      expect(field('date').getAttribute('aria-label')).toBe('วันที่ออกของ DKSH')
      expect(field('time').value).toBe('')
      expect(field('time').getAttribute('aria-label')).toBe('เวลาออกของ DKSH')
    })

    it('sends the typed date and time to finish, then drops the truck', async () => {
      await create(board({ leftOpen: [left()] }))
      api.finish.and.returnValue(of(left({ status: 'DONE' })))
      api.getBoard.and.returnValue(of(board({ leftOpen: [] })))
      press('ระบุเวลาออก')

      type('date', '2026-11-24')
      type('time', '08:15')
      press('ยืนยัน')

      expect(api.finish).toHaveBeenCalledOnceWith(21, { finishedAt: '2026-11-24T08:15', by: '4065' })
      expect(api.finishTime).not.toHaveBeenCalled()
      expect(toast.success).toHaveBeenCalledOnceWith('ปล่อยรถแล้ว — DKSH')
      expect(section()).toBeNull()
    })

    for (const [when, date, time, message] of [
      ['before the gate call', '2026-11-23', '15:19', '(23/11 15:20 น.)'],
      ['after now', '2026-11-25', '12:31', 'ไม่เกินเวลาปัจจุบัน'],
      ['with no time', '2026-11-23', '', 'กรุณาระบุเวลาออก'],
    ]) {
      it(`refuses a release ${when} without calling the API`, async () => {
        await create(board({ leftOpen: [left()] }))
        press('ระบุเวลาออก')

        type('date', date)
        type('time', time)
        press('ยืนยัน')

        expect(section()!.querySelector('[role="alert"]')!.textContent).toContain(message)
        expect(api.finish).not.toHaveBeenCalled()
      })
    }

    it('shows the server refusal and keeps what was typed', async () => {
      await create(board({ leftOpen: [left()] }))
      const refusal = 'เวลาออกต้องอยู่ระหว่าง 23/11 15:20 ถึง 25/11 12:30'
      api.finish.and.returnValue(throwError(() => new HttpErrorResponse({ status: 400, error: { error: refusal } })))
      press('ระบุเวลาออก')

      type('date', '2026-11-24')
      type('time', '09:00')
      press('ยืนยัน')

      expect(toast.danger).toHaveBeenCalledOnceWith(refusal)
      expect(field('date').value).toBe('2026-11-24')
      expect(field('time').value).toBe('09:00')
      expect(rows().length).toBe(1)
    })
  })

  describe('visits of earlier days that never unloaded', () => {
    const waiting = visit(31, {
      status: 'WAITING', visitDate: '2026-11-23T00:00:00', queueNo: 6, supplierName: 'DKSH',
      arrivedAt: '2026-11-23T14:05:00', orders: [{ compType: 'HU', orderNumb: 'PO1' }],
    })
    const booked = visit(32, {
      status: 'BOOKED', source: 'BOOKED', visitDate: '2026-11-24T00:00:00', queueNo: null, supplierName: 'Zuellig',
      arrivedAt: null, windowLabel: '13:00–15:00', createdBy: 'SUPPLIER', billCount: 8, sizeClass: 'L',
      orders: [{ compType: 'DN', orderNumb: 'D7' }],
    })
    const root = () => fixture.nativeElement as HTMLElement
    const section = () => root().querySelector('[data-testid="left-open"]')
    const headings = () => Array.from(section()!.querySelectorAll('h2')).map(e => e.textContent)
    const rows = () => Array.from(section()!.querySelectorAll('[data-testid="left-pending-truck"]'))
      .map(e => e.textContent!.replace(/\s+/g, ' '))
    const button = (row: number) => section()!.querySelectorAll('[data-testid="left-pending-truck"] button')[row] as HTMLButtonElement
    const click = (row: number) => {
      button(row).click()
      fixture.detectChanges()
    }

    it('shows a waiting and a booked visit in their own groups without counting them today', async () => {
      await create(board({ leftPending: [waiting, booked] }))

      expect(section()!.textContent).toContain('รายการค้างจากวันก่อน (2)')
      expect(headings()).toEqual(['เช็คอินแล้ว ยังไม่ได้เรียกเข้าประตู', 'จองไว้ แต่รถไม่มา'])
      const [first, second] = rows()
      for (const part of ['23/11/2569', 'คิว 6', 'DKSH', '3 บิล', 'มาถึง 14:05', 'HU PO1']) expect(first).toContain(part)
      expect(first).not.toContain('จองโดย')
      for (const part of ['24/11/2569', 'Zuellig', 'ใหญ่ · 8 บิล', 'จอง 13:00–15:00', 'DN D7', 'จองโดย ซัพพลายเออร์']) expect(second).toContain(part)
      expect(second).not.toContain('คิว')
      expect(section()!.textContent).toContain('ให้เช็คอินใหม่ในวันนี้')
      expect(text()).toContain('รอเรียก 2')
      expect(text()).toContain('จองไว้ยังไม่มา 1')
    })

    it('puts the unloading group first', async () => {
      await create(board({
        leftOpen: [visit(21, { status: 'UNLOADING', visitDate: '2026-11-23', gateName: '8' })],
        leftPending: [waiting, booked],
      }))

      expect(headings()).toEqual(['รถยังไม่ได้ปล่อย', 'เช็คอินแล้ว ยังไม่ได้เรียกเข้าประตู', 'จองไว้ แต่รถไม่มา'])
    })

    it('shows no section when both lists are empty', async () => {
      await create(board({ leftOpen: [], leftPending: [] }))

      expect(section()).toBeNull()
    })

    for (const [row, left, status, label, name, reason] of [
      [0, waiting, 'WAITING', 'ปิดรายการ (ไม่ได้ลงของ)', 'คิว 6 DKSH', 'ค้างจากวันก่อน: เช็คอินแล้วไม่ได้เรียกเข้าประตู (4065)'],
      [1, booked, 'BOOKED', 'ปิดรายการ (รถไม่มา)', 'Zuellig', 'ค้างจากวันก่อน: รถไม่มาตามที่จอง (4065)'],
    ] as const) {
      it(`closes a ${status} visit on the second press with its reason, then drops it`, async () => {
        await create(board({ leftPending: [waiting, booked] }))
        api.cancel.and.returnValue(of({ ...left, status: 'CANCELLED' }))
        api.getBoard.and.returnValue(of(board({ leftPending: [] })))
        expect(button(row).textContent!.trim()).toBe(label)
        expect(button(row).getAttribute('aria-label')).toBe(`${label} ${name}`)

        click(row)
        expect(api.cancel).not.toHaveBeenCalled()
        expect(button(row).textContent!.trim()).toBe('กดอีกครั้งเพื่อยืนยัน')
        expect(button(row).getAttribute('aria-label')).toBe(`กดอีกครั้งเพื่อยืนยัน ${name}`)
        click(row)

        expect(api.cancel).toHaveBeenCalledOnceWith(left.id, reason, status)
        expect(section()).toBeNull()
      })
    }

    it('shows the server text of VISIT_CHANGED and reloads', async () => {
      await create(board({ leftPending: [waiting] }))
      api.cancel.and.returnValue(throwError(() => new HttpErrorResponse({
        status: 409, error: { error: 'รถคันนี้เข้าประตูแล้ว', code: 'VISIT_CHANGED' },
      })))

      click(0)
      click(0)

      expect(toast.danger).toHaveBeenCalledOnceWith('รถคันนี้เข้าประตูแล้ว')
      expect(api.getBoard).toHaveBeenCalledTimes(2)
    })

    it('still shows the unloading group with an older API that sends no leftPending', async () => {
      await create(board({ leftOpen: [visit(21, { status: 'UNLOADING', visitDate: '2026-11-23', gateName: '8' })] }))

      expect(headings()).toEqual(['รถยังไม่ได้ปล่อย'])
      expect(rows()).toEqual([])
    })
  })

  describe('gate types', () => {
    const typedBoard = () => board({
      queue: [visit(2, { sizeClass: 'L', preferredGateType: 'LARGE', queuePosition: 1 })],
      gates: [
        { ...gate(7), gateType: 'LARGE' },
        { ...gate(8, [visit(3, { status: 'UNLOADING', gateId: 8, gateName: '8' })]), gateType: 'NORMAL' },
        { ...gate(11), gateType: 'EXPRESS' },
        gate(12),
      ],
    })
    const buttons = () => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button[aria-label^="ส่งคิว"]'))

    it('labels each gate card with its type, NORMAL when the API sends none', async () => {
      await create(typedBoard())
      const labels = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="gate-type"]')).map(e => e.textContent?.trim())
      expect(labels).toEqual(['รถใหญ่', 'ทั่วไป', 'ด่วน', 'ทั่วไป'])
    })

    it('marks only gates of the preferred type as suggested and keeps every gate clickable', async () => {
      await create(typedBoard())
      const all = buttons()
      const suggested = all.filter(b => b.classList.contains('receiving-board__suggested'))
      expect(suggested.map(b => b.getAttribute('aria-label'))).toEqual(['ส่งคิว 2 เข้าประตู 7 (ประตูที่แนะนำ)'])
      expect(all.length).toBe(4)
      expect(all.every(b => !b.disabled)).toBeTrue()
    })
  })

  describe('timeline view', () => {
    const toggle = (id: string) => ((fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`) as HTMLButtonElement).click()
    const timelineEl = () => (fixture.nativeElement as HTMLElement).querySelector('[data-testid="receiving-timeline"]')

    it('shows the board by default and the timeline after the toggle, and back', async () => {
      await create()
      expect(timelineEl()).toBeNull()

      toggle('receiving-view-timeline')
      fixture.detectChanges()
      expect(timelineEl()).not.toBeNull()
      expect(text()).toContain('จองไว้')
      expect(text()).not.toContain('เช็คอินรถที่ไม่ได้จอง')

      toggle('receiving-view-board')
      fixture.detectChanges()
      expect(timelineEl()).toBeNull()
      expect(text()).toContain('เช็คอินรถที่ไม่ได้จอง')
    })

    it('draws the unloading truck as an in-progress bar on its gate', async () => {
      await create(board({
        gates: [gate(7), gate(8, [visit(3, { status: 'UNLOADING', gateId: 8, gateName: '8', calledAt: '2026-11-25T10:00:00' })])],
      }))
      toggle('receiving-view-timeline')
      fixture.detectChanges()

      const live = (fixture.nativeElement as HTMLElement).querySelectorAll('.receiving-timeline__bar--live')
      expect(live.length).toBe(1)
      expect(live[0].getAttribute('aria-label')).toContain('ผู้ส่ง 3')
    })
  })
})
