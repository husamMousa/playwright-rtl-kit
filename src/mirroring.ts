// Whether an element is drawn flipped horizontally, wherever the flip was applied.

import { expect, type Locator } from '@playwright/test'
import type { PollOptions } from './types'

/**
 * -1 when the element is drawn mirrored (flipped horizontally), 1 otherwise. Combines the
 * `transform` and the individual `scale` property of the element and all its ancestors, so it
 * does not matter at which level the flip was applied.
 */
export async function horizontalFlip(locator: Locator): Promise<number> {
  return locator.evaluate((element) => {
    const sign = (value: number) => (value < 0 ? -1 : 1)
    let result = 1
    for (let node: Element | null = element; node; node = node.parentElement) {
      const style = getComputedStyle(node)
      if (style.scale && style.scale !== 'none') {
        const first = style.scale.trim().split(/\s+/)[0] ?? '1'
        result *= sign(Number.parseFloat(first))
      }
      if (style.transform && style.transform !== 'none') {
        result *= sign(new DOMMatrixReadOnly(style.transform).a)
      }
    }
    return result
  })
}

/** A directional icon (arrows, "next", "back", send, undo) must point the other way in RTL. */
export async function expectMirrored(locator: Locator, options?: PollOptions): Promise<void> {
  await expect
    .poll(() => horizontalFlip(locator), { message: 'expected the element to be mirrored', ...options })
    .toBe(-1)
}

/** Icons without a direction (search, bell, check, close) must not be flipped, in any language. */
export async function expectNotMirrored(locator: Locator, options?: PollOptions): Promise<void> {
  await expect
    .poll(() => horizontalFlip(locator), { message: 'expected the element not to be mirrored', ...options })
    .toBe(1)
}
