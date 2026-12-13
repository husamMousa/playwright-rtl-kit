// A line of Arabic, English and a number is assembled by the bidi algorithm at layout time. The
// words can all be present and correct and still be put on screen in an order no reader of the
// language would say them in. The only way to check it is to measure where the glyphs landed.

import { expect, test } from '@playwright/test'
import { expectReadingOrder, expectRunReadsLtr, runBox } from '../src'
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
