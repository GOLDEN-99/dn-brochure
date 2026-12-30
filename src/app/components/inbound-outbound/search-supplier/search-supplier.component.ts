import { Component, inject, model, output, signal, ChangeDetectionStrategy } from '@angular/core';
import { SupllierSelectComponent } from "../supllier-select/supllier-select.component";
import { FormsModule } from '@angular/forms';
import { IbobCompService } from '../../../service/supplier/ibob-comp.service';
import { TSupplierComp } from '../../../types/ibob-supplier.type';

@Component({
  selector: 'app-search-supplier',
  imports: [SupllierSelectComponent, FormsModule],
  templateUrl: './search-supplier.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: ''
})
export class SearchSupplierComponent {
  selectedSuplier = output<TSupplierComp>()
  private compService = inject(IbobCompService)
  items = this.compService.compList
  groupCode = this.compService.groupCode
  term = this.compService.term

}


type TOpt = { id: number, label: string } | null
