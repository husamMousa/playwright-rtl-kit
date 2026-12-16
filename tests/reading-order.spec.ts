// A line of Arabic, English and a number is assembled by the bidi algorithm at layout time. The
// words can all be present and correct and still be put on screen in an order no reader of the
// language would say them in. The only way to check it is to measure where the glyphs landed.

import { expect, test } from '@playwright/test'
import { expectReadingOrder, expectRunReadsLtr, runBox, visualLines } from '../src'
import { expectCaught, openDemo } from './support/demo'

// "مراجعة Landing Page للعميل 4120", in the order a reader says it.
const runs = ['مراجعة', 'Landing Page', 'للعميل', '4120']

test('a mixed title reads right to left, with each Latin run left to right inside', async ({ page }) => {
  const el = await openDemo(page, 'correct')
  await expectReadingOrder(el.cardTitle, runs, 'rtl')
  await expectRunReadsLtr(el.cardTitle, 'Landing Page')
  await expectRunReadsLtr(el.cardTitle, '4120')
})

test('a title laid out left to right is caught', async ({ page }) => {
  const el = await openDemo(page, 'broken')
  await expect(el.cardTitle, 'the text itself is unchanged').toHaveText('مراجعة Landing Page للعميل 4120')
  await expectCaught('title in the wrong reading order', () => expectReadingOrder(el.cardTitle, runs, 'rtl'))
})

test('the broken title holds every run, with the line assembled the other way', async ({ page }) => {
  const el = await openDemo(page, 'broken')
  // The defect is not a missing run or a mangled word: every run is present, and each Latin run
  // still reads the right way inside itself. It is the sequence that is wrong.
  await expectRunReadsLtr(el.cardTitle, 'Landing Page')
  await expectReadingOrder(el.cardTitle, ['مراجعة', 'Landing Page'], 'ltr')

  // The word an Arabic line starts with has become the leftmost thing on it.
  const first = await runBox(el.cardTitle, 'مراجعة')
  const client = await runBox(el.cardTitle, 'للعميل')
  expect(first.left, 'the first word of the line should not be its leftmost word')
    .toBeLessThan(client.left)
})

test('a wrapped paragraph is read line by line, not as one long row', async ({ page }) => {
  const el = await openDemo(page, 'correct')
  const lines = await visualLines(el.summary)
  expect(lines.length, 'the summary should wrap').toBeGreaterThan(1)

  // Across lines, reading order means "later line comes after earlier line", and only within a
  // line does right to left apply. Sorting every character of the paragraph by x, which is what
  // a line-blind implementation does, would interleave the lines into nonsense.
  await expectReadingOrder(el.summary, ['تمت مراجعة', 'Call to Action', '768', 'محاولة'], 'rtl')
  await expectRunReadsLtr(el.summary, 'Call to Action')
  await expectRunReadsLtr(el.summary, '768')
})

test('the same paragraph in English reads left to right across its lines', async ({ page }) => {
  const el = await openDemo(page, 'english')
  const lines = await visualLines(el.summary)
  expect(lines.length).toBeGreaterThan(1)
  await expectReadingOrder(el.summary, ['The page', 'Call to Action', '768', 'attempt'], 'ltr')
})

test('a run that wraps onto the next line is still read left to right', async ({ page }) => {
  const el = await openDemo(page, 'correct')
  // Narrowing the card forces the Latin run to break across two lines. Its second line starts
  // further left than its first ends, which a naive left-to-right check would call a failure.
  await page.locator('.card').evaluate(card => card.style.setProperty('max-width', '260px'))
  await expectRunReadsLtr(el.summary, 'Call to Action')
  expect((await visualLines(el.summary)).length, 'it really did wrap further').toBeGreaterThan(3)
})
