import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form } from '@angular/forms/signals';
import { OtherIncomeEventSelectComponent } from './other-income-event-select.component';
import { OtherIncomeEventService } from '../../services/other-income-event.service';
import { TContractLabel } from '../../types/other-income.type';

describe('OtherIncomeEventSelectComponent', () => {
  const events: TContractLabel[] = [
    { id: 1, eventName: 'DC Support', eventType: 'ORDER', isActive: true },
    { id: 2, eventName: 'Rebate เก่า', eventType: 'ORDER', isActive: false },
    { id: 3, eventName: 'Light Box', eventType: 'BRANCH', isActive: true },
  ];

  it('offers only active labels of the requested type', () => {
    TestBed.configureTestingModule({
      imports: [OtherIncomeEventSelectComponent],
      providers: [{ provide: OtherIncomeEventService, useValue: { event: signal(events) } }],
    });
    const fixture = TestBed.createComponent(OtherIncomeEventSelectComponent);
    fixture.componentRef.setInput('form', TestBed.runInInjectionContext(() => form(signal<TContractLabel | null>(null))));
    fixture.componentRef.setInput('eventType', 'ORDER');
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('button.form-select') as HTMLButtonElement).click();
    fixture.detectChanges();

    const offered = Array.from(fixture.nativeElement.querySelectorAll('.dropdown-item') as NodeListOf<HTMLElement>)
      .map(el => el.textContent!.trim());
    expect(offered).toEqual(['DC Support']);
  });
});
