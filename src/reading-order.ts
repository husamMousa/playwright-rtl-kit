// Where characters actually land on screen. This is the part `dir="rtl"` cannot tell you: the
// bidi algorithm reorders a line at layout time, so the only honest check is to measure the
// rendered glyphs.

import { expect, type Locator } from '@playwright/test'
import type { Direction } from './types'

export interface CharacterBox {
  /** The character itself. */
  char: string
  /** Its offset in the element's text, in logical (source) order. */
  index: number
  left: number
  right: number
  top: number
}

/** Every visible character of the element with its position on screen, in logical order. */
export async function characterBoxes(locator: Locator): Promise<{ text: string, boxes: CharacterBox[] }> {
  return locator.evaluate((element) => {
    const boxes: CharacterBox[] = []
    let text = ''
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      const value = node.data
      for (let offset = 0; offset < value.length; offset++) {
        const char = value[offset] ?? ''
        const index = text.length + offset
        if (/\s/.test(char)) {
          continue
        }
        const range = document.createRange()
        range.setStart(node, offset)
        range.setEnd(node, offset + 1)
        const rect = range.getBoundingClientRect()
        if (rect.width > 0 || rect.height > 0) {
          boxes.push({ char, index, left: rect.left, right: rect.right, top: rect.top })
        }
      }
      text += value
    }
    return { text, boxes }
  })
}

/**
 * The element's characters as they appear on screen, read from left to right (whitespace left
 * out, one line expected). "+962 79 123 4567" shown correctly gives "+962791234567"; shown
 * without isolation in an RTL line, the groups come out reversed.
 */
export async function visualText(locator: Locator): Promise<string> {
  const { boxes } = await characterBoxes(locator)
  return [...boxes].sort((a, b) => (a.left + a.right) - (b.left + b.right)).map(box => box.char).join('')
}

/** Where a piece of the element's text sits on screen: the span of its visible characters. */
export async function runBox(locator: Locator, run: string): Promise<{ left: number, right: number }> {
  const { text, boxes } = await characterBoxes(locator)
  const start = text.indexOf(run)
  if (start < 0) {
    throw new Error(`"${run}" is not in "${text}"`)
  }
  const inRun = boxes.filter(box => box.index >= start && box.index < start + run.length)
  if (inRun.length === 0) {
    throw new Error(`"${run}" has no visible characters`)
  }
  return { left: Math.min(...inRun.map(box => box.left)), right: Math.max(...inRun.map(box => box.right)) }
}

/**
 * Pieces of one line appear in reading order: from right to left in RTL, left to right in LTR.
 * For mixed text (Arabic, English and numbers in one line) pass the runs in logical order, the
 * order a reader of that language says them in.
 */
export async function expectReadingOrder(locator: Locator, runs: string[], dir: Direction): Promise<void> {
  const boxes = []
  for (const run of runs) {
    boxes.push({ run, ...(await runBox(locator, run)) })
  }
  for (let i = 1; i < boxes.length; i++) {
    const before = boxes[i - 1]!
    const after = boxes[i]!
    const inOrder = dir === 'rtl' ? after.right <= before.left + 1 : after.left >= before.right - 1
    expect(inOrder, `"${after.run}" should come after "${before.run}" reading ${dir}`).toBe(true)
  }
}

/** A run of Latin letters or digits reads left to right on screen, wherever it sits. */
export async function expectRunReadsLtr(locator: Locator, run: string): Promise<void> {
  const { text, boxes } = await characterBoxes(locator)
  const start = text.indexOf(run)
  expect(start, `"${run}" is not in "${text}"`).toBeGreaterThanOrEqual(0)
  const inRun = boxes.filter(box => box.index >= start && box.index < start + run.length)
  const lefts = inRun.map(box => box.left)
  expect(lefts, `"${run}" should read left to right`).toEqual([...lefts].sort((a, b) => a - b))
}
