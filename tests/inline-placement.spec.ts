// Physical CSS is the defect that survives longest, because it is invisible in the language the
// interface was built in. `left: 0` and `margin-left` are correct in English and wrong in
// Arabic, and nothing in the markup says so. Both checks measure positions on screen.

import { expect, test } from '@playwright/test'
import { expectAtInlineStart, expectInlineGap, horizontalSide, inlineGap } from '../src'
import { expectCaught, openDemo } from './support/demo'

test('the sidebar sits at the start of the line, which is the right in Arabic', async ({ page }) => {
  const el = await openDemo(page, 'correct')
  await expectAtInlineStart(page, el.sidebar, 'rtl')
})

test('a sidebar pinned with left: 0 is caught', async ({ page }) => {
  const el = await openDemo(page, 'broken')
  expect(await horizontalSide(page, el.sidebar), 'it is drawn on the far side of the page').toBe('left')
  await expectCaught('sidebar on the wrong side', () => expectAtInlineStart(page, el.sidebar, 'rtl'))
})

test('a bullet and its label are spaced apart in reading order', async ({ page }) => {
  const el = await openDemo(page, 'correct')
  await expectInlineGap(el.bullet, el.metaLabel, 'rtl', 8)
})

test('a gap written as margin-left is caught', async ({ page }) => {
  const el = await openDemo(page, 'broken')
  const gap = await inlineGap(el.bullet, el.metaLabel, 'rtl')
  expect(gap, 'the gap has moved to the outside of the pair, so the two now touch').toBeLessThan(1)
  await expectCaught('no gap between the bullet and its label', () =>
    expectInlineGap(el.bullet, el.metaLabel, 'rtl', 8))
})
