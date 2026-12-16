// Where characters actually land on screen. This is the part `dir="rtl"` cannot tell you: the
// bidi algorithm reorders a line at layout time, so the only honest check is to measure the
// rendered glyphs.
//
// Everything here is line aware. Text that wraps is read line by line, top to bottom, and within
// a line in the direction the line runs, which is how a person reads it.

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
  bottom: number
}

/** A rectangle, and which rendered line of the element it belongs to. */
export interface RunBox {
  left: number
  right: number
  top: number
  bottom: number
  /** The rendered line the run starts on, counted from 0 at the top. */
  firstLine: number
  /** The rendered line the run ends on. The two differ when the run wrapped. */
  lastLine: number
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
          boxes.push({ char, index, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom })
        }
      }
      text += value
    }
    return { text, boxes }
  })
}

/**
 * Groups characters into the lines they were rendered on. Two characters share a line when one's
 * vertical midpoint falls inside the other's span, which tolerates the different heights of
 * Arabic, Latin and digits sitting on one baseline.
 */
export function groupIntoLines(boxes: CharacterBox[]): CharacterBox[][] {
  const sorted = [...boxes].sort((a, b) => a.top - b.top || a.left - b.left)
  const lines: { top: number, bottom: number, boxes: CharacterBox[] }[] = []
  for (const box of sorted) {
    const middle = (box.top + box.bottom) / 2
    const line = lines.find(candidate => middle >= candidate.top && middle <= candidate.bottom)
    if (line) {
      line.top = Math.min(line.top, box.top)
      line.bottom = Math.max(line.bottom, box.bottom)
      line.boxes.push(box)
    } else {
      lines.push({ top: box.top, bottom: box.bottom, boxes: [box] })
    }
  }
  return lines.sort((a, b) => a.top - b.top).map(line => line.boxes)
}

/** The line each character index was rendered on, keyed by the index in the element's text. */
function lineOfIndex(boxes: CharacterBox[]): Map<number, number> {
  const map = new Map<number, number>()
  groupIntoLines(boxes).forEach((line, number) => {
    for (const box of line) {
      map.set(box.index, number)
    }
  })
  return map
}

/**
 * The element's characters as they appear on screen: line by line from the top, and within each
 * line from left to right, with whitespace left out. "+962 79 123 4567" shown correctly gives
 * "+962791234567"; shown without isolation in a right-to-left line, the groups come out reversed.
 */
export async function visualText(locator: Locator): Promise<string> {
  const { boxes } = await characterBoxes(locator)
  return groupIntoLines(boxes)
    .map(line => [...line].sort((a, b) => (a.left + a.right) - (b.left + b.right)).map(box => box.char).join(''))
    .join('')
}

/** The element's characters as they appear on screen, one string per rendered line. */
export async function visualLines(locator: Locator): Promise<string[]> {
  const { boxes } = await characterBoxes(locator)
  return groupIntoLines(boxes)
    .map(line => [...line].sort((a, b) => (a.left + a.right) - (b.left + b.right)).map(box => box.char).join(''))
}

/** Where a piece of the element's text sits on screen, and which lines it occupies. */
export async function runBox(locator: Locator, run: string): Promise<RunBox> {
  const { text, boxes } = await characterBoxes(locator)
  return placeRun(text, boxes, run)
}

function placeRun(text: string, boxes: CharacterBox[], run: string): RunBox {
  const start = text.indexOf(run)
  if (start < 0) {
    throw new Error(`"${run}" is not in "${text}"`)
  }
  const inRun = boxes.filter(box => box.index >= start && box.index < start + run.length)
  if (inRun.length === 0) {
    throw new Error(`"${run}" has no visible characters`)
  }
  const lines = lineOfIndex(boxes)
  const numbers = inRun.map(box => lines.get(box.index) ?? 0)
  return {
    left: Math.min(...inRun.map(box => box.left)),
    right: Math.max(...inRun.map(box => box.right)),
    top: Math.min(...inRun.map(box => box.top)),
    bottom: Math.max(...inRun.map(box => box.bottom)),
    firstLine: Math.min(...numbers),
    lastLine: Math.max(...numbers)
  }
}

/** The part of a run that was rendered on one particular line. */
function runOnLine(text: string, boxes: CharacterBox[], run: string, line: number): { left: number, right: number } {
  const start = text.indexOf(run)
  const lines = lineOfIndex(boxes)
  const onLine = boxes.filter(
    box => box.index >= start && box.index < start + run.length && lines.get(box.index) === line
  )
  return { left: Math.min(...onLine.map(box => box.left)), right: Math.max(...onLine.map(box => box.right)) }
}

/**
 * Pieces of the element's text appear in reading order: later lines come after earlier ones, and
 * within a line the order runs right to left in RTL and left to right in LTR. Pass the runs in
 * logical order, the order a reader of that language says them in.
 */
export async function expectReadingOrder(locator: Locator, runs: string[], dir: Direction): Promise<void> {
  const { text, boxes } = await characterBoxes(locator)
  const placed = runs.map(run => ({ run, ...placeRun(text, boxes, run) }))

  for (let i = 1; i < placed.length; i++) {
    const before = placed[i - 1]!
    const after = placed[i]!

    if (after.firstLine > before.lastLine) {
      continue
    }
    expect(
      after.firstLine >= before.lastLine,
      `"${after.run}" is on line ${after.firstLine}, above "${before.run}" on line ${before.lastLine}`
    ).toBe(true)

    const line = before.lastLine
    const left = runOnLine(text, boxes, before.run, line)
    const right = runOnLine(text, boxes, after.run, line)
    const inOrder = dir === 'rtl' ? right.right <= left.left + 1 : right.left >= left.right - 1
    expect(inOrder, `"${after.run}" should come after "${before.run}" reading ${dir}`).toBe(true)
  }
}

/**
 * A run of Latin letters or digits reads left to right on screen, wherever it sits. A run that
 * wrapped is checked line by line, since its second line legitimately starts further left.
 */
export async function expectRunReadsLtr(locator: Locator, run: string): Promise<void> {
  const { text, boxes } = await characterBoxes(locator)
  const start = text.indexOf(run)
  expect(start, `"${run}" is not in "${text}"`).toBeGreaterThanOrEqual(0)
  const inRun = boxes.filter(box => box.index >= start && box.index < start + run.length)
  const lines = lineOfIndex(boxes)

  for (const line of new Set(inRun.map(box => lines.get(box.index)))) {
    const lefts = inRun.filter(box => lines.get(box.index) === line).map(box => box.left)
    expect(lefts, `"${run}" should read left to right`).toEqual([...lefts].sort((a, b) => a - b))
  }
}
