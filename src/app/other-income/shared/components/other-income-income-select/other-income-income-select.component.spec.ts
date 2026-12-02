import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form } from '@angular/forms/signals';
import { OtherIncomeIncomeSelectComponent } from './other-income-income-select.component';
import { OtherIncomeIncomeService } from '../../services/other-income-income.service';
import { TIncomeLabel } from '../../types/other-income.type';

describe('OtherIncomeIncomeSelectComponent', () => {
  const incomes: TIncomeLabel[] = [
    { id: 1, incomeName: 'จ่ายเป็นเช็ค', incomeType: 'Invoice', isActive: true },
    { id: 2, incomeName: 'จ่ายเป็นทองคำ', incomeType: 'Invoice', isActive: false },
    { id: 3, incomeName: 'CN ลดมากับบิล', incomeType: 'Bill', isActive: true },
  ];

  it('offers only active labels of the requested type', () => {
    TestBed.configureTestingModule({
      imports: [OtherIncomeIncomeSelectComponent],
      providers: [{ provide: OtherIncomeIncomeService, useValue: { income: signal(incomes) } }],
    });
    const fixture = TestBed.createComponent(OtherIncomeIncomeSelectComponent);
    fixture.componentRef.setInput('form', TestBed.runInInjectionContext(() => form(signal<TIncomeLabel | null>(null))));
    fixture.componentRef.setInput('incomeType', 'Invoice');
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('button.form-select') as HTMLButtonElement).click();
    fixture.detectChanges();

    const offered = Array.from(fixture.nativeElement.querySelectorAll('.dropdown-item') as NodeListOf<HTMLElement>)
      .map(el => el.textContent!.trim());
    expect(offered).toEqual(['จ่ายเป็นเช็ค']);
  });
});
