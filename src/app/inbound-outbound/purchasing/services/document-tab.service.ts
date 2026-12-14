import { Injectable } from '@angular/core';

/** How long an opened PDF keeps its object URL: long enough for the viewer to load it. */
export const DOCUMENT_URL_TTL_MS = 60_000

/** A browser tab opened on the click, before the PDF exists. */
export type TDocumentTab = {
  /** Points the tab at the PDF. */
  show(pdf: Blob): void
  /** The call failed: drop the empty tab. */
  close(): void
}

/**
 * The window / object-URL work behind "ดูใบสั่งซื้อ", kept here so page specs can fake it. The tab is
 * opened synchronously in the click handler (a popup blocker lets that through) and only navigated once
 * the PDF has arrived.
 */
@Injectable({ providedIn: 'root' })
export class DocumentTabService {
  open(): TDocumentTab {
    const tab = window.open('', '_blank')
    if (tab) {
      tab.opener = null
      try {
        tab.document.title = 'กำลังโหลดใบสั่งซื้อ...'
      } catch {
        // A browser that does not give us the blank document still navigates the tab below.
      }
    }
    return {
      show: pdf => {
        const url = URL.createObjectURL(pdf)
        if (tab && !tab.closed) tab.location.href = url
        else window.open(url, '_blank')
        setTimeout(() => URL.revokeObjectURL(url), DOCUMENT_URL_TTL_MS)
      },
      close: () => tab?.close(),
    }
  }
}
