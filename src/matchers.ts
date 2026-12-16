// The same checks as Playwright matchers, for suites that would rather read
// `await expect(icon).toBeMirrored()` than `await expectMirrored(icon)`.
//
// Import `expect` from here instead of from @playwright/test and both sets are available, the
// built-in matchers and these. Every matcher supports `.not`, which is how an icon that must not
// flip is written: `await expect(bell).not.toBeMirrored()`.

import { expect as baseExpect, type Locator, type Page } from '@playwright/test'
import { ISOLATING } from './isolation'
import { expectAtInlineEnd, expectAtInlineStart } from './direction'
import { expectInlineGap } from './spacing'
import { expectLatinDigits, expectSingleDigitSystem } from './digits'
import { expectReadingOrder, expectRunReadsLtr } from './reading-order'
import { horizontalFlip } from './mirroring'
import { expectMirrorsCleanly, type MirrorOptions } from './mirror-audit'
import type { Direction, PollOptions } from './types'

const DEFAULT_TIMEOUT = 5_000

interface MatcherResult {
  pass: boolean
  name: string
  message: () => string
  expected?: unknown
  actual?: unknown
}

/** Retries until the outcome the caller asked for, `.not` included, or the timeout runs out. */
async function poll<T>(read: () => Promise<T>, satisfied: (value: T) => boolean, timeout: number): Promise<T> {
  const deadline = Date.now() + timeout
  let value = await read()
  while (!satisfied(value) && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 100))
    value = await read()
  }
  return value
}

/** Turns one of the plain assertions into a matcher, keeping its failure message. */
async function fromAssertion(
  name: string,
  assertion: () => Promise<void>,
  whenNegated: string
): Promise<MatcherResult> {
  let failure: Error | undefined
  try {
    await assertion()
  } catch (caught) {
    failure = caught as Error
  }
  const pass = !failure
  return { pass, name, message: () => (pass ? whenNegated : failure!.message) }
}

export const expect = baseExpect.extend({
  /** The element is drawn flipped horizontally, counting every transform up the ancestor chain. */
  async toBeMirrored(locator: Locator, options?: PollOptions): Promise<MatcherResult> {
    const wanted = (flip: number) => flip === -1
    const flip = await poll(
      () => horizontalFlip(locator),
      value => (this.isNot ? !wanted(value) : wanted(value)),
      options?.timeout ?? DEFAULT_TIMEOUT
    )
    const pass = wanted(flip)
    return {
      pass,
      name: 'toBeMirrored',
      expected: -1,
      actual: flip,
      message: () => (pass
        ? 'Expected the element not to be mirrored, but it is drawn flipped. An icon with no direction of its own should look the same in both languages.'
        : 'Expected the element to be mirrored, but it is drawn the same way round. An icon that points somewhere should point the other way when the line runs the other way.')
    }
  },

  /** The element is a real bidi isolation boundary, in the direction given. */
  async toBeIsolated(locator: Locator, dir: Direction = 'ltr', options?: PollOptions): Promise<MatcherResult> {
    const read = () => locator.evaluate((element) => {
      const style = getComputedStyle(element)
      return { direction: style.direction, unicodeBidi: style.unicodeBidi }
    })
    const wanted = (style: { direction: string, unicodeBidi: string }) =>
      style.direction === dir && ISOLATING.includes(style.unicodeBidi)
    const style = await poll(
      read,
      value => (this.isNot ? !wanted(value) : wanted(value)),
      options?.timeout ?? DEFAULT_TIMEOUT
    )
    const pass = wanted(style)
    return {
      pass,
      name: 'toBeIsolated',
      expected: `direction: ${dir}, unicode-bidi: ${ISOLATING.join(' | ')}`,
      actual: `direction: ${style.direction}, unicode-bidi: ${style.unicodeBidi}`,
      message: () => (pass
        ? `Expected the element not to be isolated, but it computes direction: ${style.direction} and unicode-bidi: ${style.unicodeBidi}.`
        : `Expected the element to be an isolated ${dir} run, but it computes direction: ${style.direction} and unicode-bidi: ${style.unicodeBidi}. Wrap it in <bdi dir="${dir}">, or give it a dir attribute, so the text around it cannot reorder it.`)
    }
  },

  /** The runs appear in reading order: pass them in the order a reader says them in. */
  async toReadInOrder(locator: Locator, runs: string[], dir: Direction): Promise<MatcherResult> {
    return fromAssertion(
      'toReadInOrder',
      () => expectReadingOrder(locator, runs, dir),
      `Expected the runs not to appear in ${dir} reading order, but they do.`
    )
  },

  /** One run of Latin letters or digits reads left to right on screen. */
  async toReadLeftToRight(locator: Locator, run: string): Promise<MatcherResult> {
    return fromAssertion(
      'toReadLeftToRight',
      () => expectRunReadsLtr(locator, run),
      `Expected "${run}" not to read left to right, but it does.`
    )
  },

  /** The element sits at the start of the line: the right in RTL, the left in LTR. */
  async toBeAtInlineStart(locator: Locator, dir: Direction): Promise<MatcherResult> {
    return fromAssertion(
      'toBeAtInlineStart',
      () => expectAtInlineStart(locator.page(), locator, dir),
      `Expected the element not to be at the inline start of an ${dir} page, but it is.`
    )
  },

  /** The element sits at the end of the line: the left in RTL, the right in LTR. */
  async toBeAtInlineEnd(locator: Locator, dir: Direction): Promise<MatcherResult> {
    return fromAssertion(
      'toBeAtInlineEnd',
      () => expectAtInlineEnd(locator.page(), locator, dir),
      `Expected the element not to be at the inline end of an ${dir} page, but it is.`
    )
  },

  /** The element is followed, in reading order, by `next` with a gap between them. */
  async toBeSpacedFrom(locator: Locator, next: Locator, dir: Direction, minimum = 1): Promise<MatcherResult> {
    return fromAssertion(
      'toBeSpacedFrom',
      () => expectInlineGap(locator, next, dir, minimum),
      `Expected less than ${minimum}px between the two elements reading ${dir}, but there is more.`
    )
  },

  /** Every number in the element's text uses 0-9. */
  async toUseLatinDigits(locator: Locator): Promise<MatcherResult> {
    return fromAssertion(
      'toUseLatinDigits',
      () => expectLatinDigits(locator),
      'Expected the element to show at least one non-Latin digit, but every number uses 0-9.'
    )
  },

  /** The element shows numbers in one decimal digit system, whichever one. */
  async toUseOneDigitSystem(locator: Locator): Promise<MatcherResult> {
    return fromAssertion(
      'toUseOneDigitSystem',
      () => expectSingleDigitSystem(locator),
      'Expected the element to mix digit systems, but it uses only one.'
    )
  },

  /** The whole page is its own mirror: nothing in it is pinned to a physical side. */
  async toMirrorCleanly(page: Page, options?: MirrorOptions): Promise<MatcherResult> {
    return fromAssertion(
      'toMirrorCleanly',
      () => expectMirrorsCleanly(page, options),
      'Expected the page to have at least one element pinned to a physical side, but it mirrors cleanly.'
    )
  }
})
