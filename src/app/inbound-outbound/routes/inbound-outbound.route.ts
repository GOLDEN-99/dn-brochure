import { Route } from '@angular/router';
import { WAREHOUSE_ROUTES } from '../warehouse/warehouse.routes';
import { PURCHASING_ROUTES } from '../purchasing/purchasing.routes';
import { SUPPLIER_ROUTES } from '../supplier/supplier.routes';
import { OtherIncomeEmplGateComponent } from '../../other-income/shared/components/other-income-empl-gate/other-income-empl-gate.component';
import { otherIncomeEmplAuthGuard } from '../../other-income/shared/guards/other-income-empl-auth.guard';

/**
 * Goods-receiving slots. Opened as `/inbound-outbound/warehouse/board?emplCode=<emplCode>`, the same
 * hand-over as Other Income v2: the guard resolves the employee and the gate blocks the page when
 * there is none. Check-ins record that employee.
 *
 * The supplier pages (`/inbound-outbound/supplier`) are public: suppliers have no employee code, a
 * signed link or the PO number + total is their only credential. They are a separate route listed
 * BEFORE the gated one, so the gate never wraps them. Purchasing (`purchasing/po-emails`, the list of
 * POs to e-mail) sits beside WAREHOUSE_ROUTES behind the same gate.
 */
export const INBOUND_OUTBOUND_ROUTES: Route[] = [
  {
    path: 'inbound-outbound',
    children: [SUPPLIER_ROUTES],
  },
  {
    path: 'inbound-outbound',
    title: 'รับสินค้าเข้าคลัง',
    component: OtherIncomeEmplGateComponent,
    canActivate: [otherIncomeEmplAuthGuard],
    children: [
      WAREHOUSE_ROUTES,
      PURCHASING_ROUTES,
    ],
  },
];
