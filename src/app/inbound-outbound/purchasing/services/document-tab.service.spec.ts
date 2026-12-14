import { TestBed } from '@angular/core/testing';
import { DOCUMENT_URL_TTL_MS, DocumentTabService } from './document-tab.service';

describe('DocumentTabService', () => {
  let svc: DocumentTabService
  let fakeTab: { opener: unknown, closed: boolean, document: { title: string }, location: { href: string }, close: jasmine.Spy }
  const pdf = new Blob(['%PDF'], { type: 'application/pdf' })

  beforeEach(() => {
    fakeTab = { opener: window, closed: false, document: { title: '' }, location: { href: '' }, close: jasmine.createSpy('close') }
    spyOn(window, 'open').and.returnValue(fakeTab as unknown as Window)
    spyOn(URL, 'createObjectURL').and.returnValue('blob:po-1')
    spyOn(URL, 'revokeObjectURL')
    jasmine.clock().install()
    svc = TestBed.inject(DocumentTabService)
  })
  afterEach(() => jasmine.clock().uninstall())

  it('opens a blank tab at once and cuts its opener', () => {
    svc.open()

    expect(window.open).toHaveBeenCalledOnceWith('', '_blank')
    expect(fakeTab.opener).toBeNull()
  })

  it('points the tab at the PDF and revokes the URL after the TTL', () => {
    svc.open()!.show(pdf)

    expect(URL.createObjectURL).toHaveBeenCalledWith(pdf)
    expect(fakeTab.location.href).toBe('blob:po-1')
    jasmine.clock().tick(DOCUMENT_URL_TTL_MS - 1)
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()
    jasmine.clock().tick(1)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:po-1')
  })

  it('closes the tab on failure', () => {
    svc.open()!.close()

    expect(fakeTab.close).toHaveBeenCalled()
  })

  it('returns null when the browser blocked the tab, and opens nothing else', () => {
    (window.open as jasmine.Spy).and.returnValue(null)

    expect(svc.open()).toBeNull()
    expect(window.open).toHaveBeenCalledTimes(1)
  })
})
