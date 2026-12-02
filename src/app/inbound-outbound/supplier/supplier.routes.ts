import { Route } from '@angular/router';
import { handleLazyLoadError } from '../../utils/lazy-load-error-handler';

/** Supplier role: anonymous. Entry by PO number + total, or the signed link from the PO e-mail. */
export const SUPPLIER_ROUTES: Route = {
  path: 'supplier',
  children: [
    {
      path: '',
      pathMatch: 'full',
      title: 'จองคิวส่งสินค้า',
      loadComponent: () => import('./components/pages/supplier-entry-page/supplier-entry-page.component')
        .then(c => c.SupplierEntryPageComponent)
        .catch(handleLazyLoadError('inbound-outbound supplier entry')),
    },
    {
      path: 'booking',
      title: 'จองคิวส่งสินค้า',
      loadComponent: () => import('./components/pages/supplier-booking-page/supplier-booking-page.component')
        .then(c => c.SupplierBookingPageComponent)
        .catch(handleLazyLoadError('inbound-outbound supplier booking')),
    },
  ],
}
