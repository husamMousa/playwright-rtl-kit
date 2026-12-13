// Spacing measured in reading order, which catches physical CSS (margin-left, padding-right,
// left) left in place of its logical counterpart.

import { expect, type Locator } from '@playwright/test'
import type { Direction } from './types'

async function rect(locator: Locator): Promise<{ left: number, right: number }> {
  const box = await locator.boundingBox()
  if (!box) {
    throw new Error('The element is not visible')
  }
  return { left: box.x, right: box.x + box.width }
}

/**
 * The space on screen between two elements of one line, measured in reading order: positive when
 * `second` follows `first` with a gap, 0 when they touch, negative when they overlap or when
 * `second` is drawn on the wrong side of `first`.
 */
export async function inlineGap(first: Locator, second: Locator, dir: Direction): Promise<number> {
  const [a, b] = await Promise.all([rect(first), rect(second)])
  return dir === 'rtl' ? a.left - b.right : b.left - a.right
}

/**
 * Two elements of one line are separated, in reading order, by at least `minimum` pixels. A gap
 * written as `margin-left` instead of `margin-inline-end` lands outside the pair in RTL and this
 * measurement drops to zero.
 */
export async function expectInlineGap(
  first: Locator,
  second: Locator,
  dir: Direction,
  minimum = 1
): Promise<void> {
  const gap = await inlineGap(first, second, dir)
  expect(gap, `expected at least ${minimum}px between the two elements reading ${dir}, measured ${Math.round(gap)}px`)
    .toBeGreaterThanOrEqual(minimum)
}

/** The space between the element and its parent's content box, on each side of the line. */
export async function inlineOffsets(locator: Locator, dir: Direction): Promise<{ start: number, end: number }> {
  const offsets = await locator.evaluate((element) => {
    const parent = element.parentElement
    if (!parent) {
      throw new Error('The element has no parent to measure against')
    }
    const own = element.getBoundingClientRect()
    const box = parent.getBoundingClientRect()
    const style = getComputedStyle(parent)
    const left = box.left + Number.parseFloat(style.borderLeftWidth) + Number.parseFloat(style.paddingLeft)
    const right = box.right - Number.parseFloat(style.borderRightWidth) - Number.parseFloat(style.paddingRight)
    return { left: own.left - left, right: right - own.right }
  })
  return dir === 'rtl'
    ? { start: offsets.right, end: offsets.left }
    : { start: offsets.left, end: offsets.right }
}
