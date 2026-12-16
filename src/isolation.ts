// Bidi isolation: text that must be laid out on its own and must not reorder its neighbours.

import { expect, type Locator } from '@playwright/test'
import type { Direction, PollOptions } from './types'

export const ISOLATING = ['isolate', 'isolate-override', 'plaintext']

/**
 * Bidi isolation (<bdi>, or any element with a `dir` attribute): its content is laid out on its
 * own, in the given direction, and cannot reorder the text around it.
 */
export async function expectIsolated(locator: Locator, dir: Direction = 'ltr', options?: PollOptions): Promise<void> {
  await expect(locator, 'the isolated run should compute its own direction').toHaveCSS('direction', dir, options)
  await expect
    .poll(() => locator.evaluate(element => getComputedStyle(element).unicodeBidi), {
      message: `expected unicode-bidi to be one of ${ISOLATING.join(', ')}`,
      ...options
    })
    .toMatch(new RegExp(`^(${ISOLATING.join('|')})$`))
}
