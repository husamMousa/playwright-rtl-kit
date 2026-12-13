// Playwright assertions for right-to-left interfaces.
//
// Every check measures the rendered page (computed styles and on-screen positions), not classes
// or attributes, so it holds whatever CSS framework or component library produced the result.
// The only dependency is @playwright/test, so this folder can be copied into any suite as it is.

export type { CharacterBox } from './reading-order'
export type { Direction, PollOptions } from './types'

export { expectAtInlineEnd, expectAtInlineStart, expectDocumentDirection, horizontalSide } from './direction'
export { digitSystems, expectLatinDigits, expectSingleDigitSystem, nonLatinDigits } from './digits'
export { expectIsolated } from './isolation'
export { expectMirrored, expectNotMirrored, horizontalFlip } from './mirroring'
export {
  characterBoxes,
  expectReadingOrder,
  expectRunReadsLtr,
  runBox,
  visualText
} from './reading-order'
export { expectInlineGap, inlineGap, inlineOffsets } from './spacing'
