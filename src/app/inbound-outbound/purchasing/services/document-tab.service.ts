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
  /**
   * `null` when the browser blocked the tab. Retrying after the PDF arrives would be blocked as well (it is no
   * longer inside the click), so the caller tells the user instead of fetching.
   */
  open(): TDocumentTab | null {
    const tab = window.open('', '_blank')
    if (!tab) return null
    tab.opener = null
    try {
      tab.document.title = 'กำลังโหลดใบสั่งซื้อ...'
    } catch {
      // A browser that does not give us the blank document still navigates the tab below.
    }
    return {
      show: pdf => {
        if (tab.closed) return
        const url = URL.createObjectURL(pdf)
        tab.location.href = url
        setTimeout(() => URL.revokeObjectURL(url), DOCUMENT_URL_TTL_MS)
      },
      close: () => tab.close(),
    }
  }
}
