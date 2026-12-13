// The page's own direction, and where an element sits on the line.

import { expect, type Locator, type Page } from '@playwright/test'
import type { Direction } from './types'

/** The document's direction: `dir` on <html>, and the direction the body actually computes. */
export async function expectDocumentDirection(page: Page, dir: Direction): Promise<void> {
  await expect(page.locator('html')).toHaveAttribute('dir', dir)
  await expect(page.locator('body')).toHaveCSS('direction', dir)
}

/** Which half of the viewport an element sits in. */
export async function horizontalSide(page: Page, locator: Locator): Promise<'left' | 'right'> {
  const box = await locator.boundingBox()
  const width = page.viewportSize()?.width ?? 0
  if (!box) {
    throw new Error('The element is not visible')
  }
  return box.x + box.width / 2 < width / 2 ? 'left' : 'right'
}

/** The element sits at the start of the line: on the right in RTL, on the left in LTR. */
export async function expectAtInlineStart(page: Page, locator: Locator, dir: Direction): Promise<void> {
  const side = await horizontalSide(page, locator)
  expect(side, `expected the element at the inline start of an ${dir} page`).toBe(dir === 'rtl' ? 'right' : 'left')
}

/** The element sits at the end of the line: on the left in RTL, on the right in LTR. */
export async function expectAtInlineEnd(page: Page, locator: Locator, dir: Direction): Promise<void> {
  const side = await horizontalSide(page, locator)
  expect(side, `expected the element at the inline end of an ${dir} page`).toBe(dir === 'rtl' ? 'left' : 'right')
}
