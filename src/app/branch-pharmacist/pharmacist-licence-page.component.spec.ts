import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { OtherIncomeEmplAuthService } from '../other-income/shared/services/other-income-empl-auth.service';
import { ToastService } from '../service/toast/toast.service';
import { BranchPharmacistService } from './branch-pharmacist.service';
import { TPharmacistCandidate } from './branch-pharmacist.types';
import { PharmacistLicencePageComponent } from './pharmacist-licence-page.component';

const pharmacist = (code: string, over: Partial<TPharmacistCandidate> = {}): TPharmacistCandidate => ({
  emplCode: code, emplName: 'ภก. ' + code, emplGroupCode: 6, homeBranchCode: '1', activeBranchCount: 0,
  licenceNo: null, licenceUpdatedBy: null, licenceUpdatedAt: null,
  ...over,
})

describe('PharmacistLicencePageComponent', () => {
  let fixture: ComponentFixture<PharmacistLicencePageComponent>
  let component: PharmacistLicencePageComponent
  let service: jasmine.SpyObj<BranchPharmacistService>
  let toast: jasmine.SpyObj<ToastService>

  const create = async (rows: TPharmacistCandidate[]) => {
    service = jasmine.createSpyObj<BranchPharmacistService>('BranchPharmacistService',
      ['getCandidates', 'setPharmacistLicence', 'clearPharmacistLicence'])
    service.getCandidates.and.returnValue(of(rows))
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'danger'])

    await TestBed.configureTestingModule({
      imports: [PharmacistLicencePageComponent],
      providers: [
        provideRouter([]),
        { provide: BranchPharmacistService, useValue: service },
        { provide: ToastService, useValue: toast },
        { provide: OtherIncomeEmplAuthService, useValue: { employee: signal({ emplCode: '4065', emplName: 'ผู้ทดสอบ' }) } },
      ],
    }).compileComponents()

    fixture = TestBed.createComponent(PharmacistLicencePageComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  }

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? ''

  it('lists pharmacists and flags the ones without a licence', async () => {
    await create([pharmacist('3001', { licenceNo: '12345' }), pharmacist('3002')])

    expect(service.getCandidates).toHaveBeenCalledOnceWith(true)
    expect(component.summary()).toEqual({ total: 2, noLicence: 1, hasLicence: 1, assigned: 0 })
    expect(text()).toContain('ภ.12345')
    expect(text()).toContain('ยังไม่ระบุ')
  })

  it('puts the caret in the licence box when a row is opened, so typing goes straight in', async () => {
    await create([pharmacist('3001', { licenceNo: '12345' })])
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('tbody button')) as HTMLButtonElement[]
    buttons.find(b => b.textContent?.trim() === 'แก้ไข')!.click()
    fixture.detectChanges()
    await fixture.whenStable()

    const input = fixture.nativeElement.querySelector('input[inputmode="numeric"]') as HTMLInputElement
    expect(document.activeElement).toBe(input)
    expect(input.selectionStart).toBe(0)
    expect(input.selectionEnd).toBe('12345'.length)
  })

  it('filters by the summary buttons and by search', async () => {
    await create([pharmacist('3001', { licenceNo: '12345' }), pharmacist('3002')])

    component.setFilter('noLicence')
    expect(component.paged().rows.map(r => r.emplCode)).toEqual(['3002'])
    component.setFilter('all')
    component.setKeyword('12345')
    expect(component.paged().rows.map(r => r.emplCode)).toEqual(['3001'])
  })

  it('renders one page at a time', async () => {
    await create(Array.from({ length: 120 }, (_, i) => pharmacist(String(1000 + i))))
    fixture.detectChanges()

    expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(50)
    expect(text()).toContain('แสดง 1–50 จาก 120 คน')
    component.goTo(2)
    fixture.detectChanges()
    expect(text()).toContain('แสดง 101–120 จาก 120 คน')
  })

  it('saves the five digits with the signed-in employee and swaps in the returned row', async () => {
    const row = pharmacist('3002')
    await create([row])
    service.setPharmacistLicence.and.returnValue(of(pharmacist('3002', { licenceNo: '00999' })))

    component.edit(row)
    expect(component.changed()).toBeFalse()
    component.draft.set('00999')
    component.save()

    expect(service.setPharmacistLicence).toHaveBeenCalledOnceWith('3002', '00999', '4065')
    expect(component.rows()[0].licenceNo).toBe('00999')
    expect(component.editingCode()).toBeNull()
    expect(toast.success).toHaveBeenCalled()
  })

  it('keeps only digits in the box and saves only at five of them', async () => {
    await create([pharmacist('3001')])
    component.edit(component.rows()[0])
    fixture.detectChanges()
    const input = fixture.nativeElement.querySelector('input[inputmode="numeric"]') as HTMLInputElement

    input.value = 'ภ.12a34'
    input.dispatchEvent(new Event('input'))
    fixture.detectChanges()
    expect(input.value).toBe('1234')
    expect(component.changed()).toBeFalse()
    expect(component.draftIncomplete()).toBeTrue()
    component.save()
    expect(service.setPharmacistLicence).not.toHaveBeenCalled()

    input.value = '1234567'
    input.dispatchEvent(new Event('input'))
    expect(input.value).toBe('12345')
    expect(component.changed()).toBeTrue()
  })

  it('clears only on the second click', async () => {
    const row = pharmacist('3001', { licenceNo: '12345' })
    await create([row])
    service.clearPharmacistLicence.and.returnValue(of(pharmacist('3001')))

    component.clear(row)
    expect(component.clearArmedCode()).toBe('3001')
    expect(service.clearPharmacistLicence).not.toHaveBeenCalled()

    component.clear(row)
    expect(service.clearPharmacistLicence).toHaveBeenCalledOnceWith('3001', '4065')
    expect(component.rows()[0].licenceNo).toBeNull()
  })

  it('shows the API reason under the row when a save is refused', async () => {
    const row = pharmacist('3002')
    await create([row])
    service.setPharmacistLicence.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 400, error: { message: 'Validation failed', errors: { pharmacistCode: ['พนักงานรหัส 3002 ไม่ได้อยู่ในกลุ่มเภสัชกร'] } },
    })))

    component.edit(row)
    component.draft.set('12345')
    component.save()
    fixture.detectChanges()

    expect(component.rowError()).toBe('พนักงานรหัส 3002 ไม่ได้อยู่ในกลุ่มเภสัชกร')
    expect(text()).toContain('ไม่ได้อยู่ในกลุ่มเภสัชกร')
    expect(component.rows()[0].licenceNo).toBeNull()
    expect(component.busy()).toBeNull()
    expect(toast.danger).toHaveBeenCalled()
  })
})
