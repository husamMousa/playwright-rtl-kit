// A directional icon has to point the other way when the line runs the other way, and an icon
// with no direction of its own has to be left alone. The flip can be applied at any level, so
// the check reads the element and all of its ancestors.

import { expect, test } from '@playwright/test'
import { expectMirrored, expectNotMirrored, horizontalFlip } from '../src'
import { expectCaught, failFast, openDemo } from './support/demo'

test('the onward arrow is mirrored and the toolbar icons are not', async ({ page }) => {
  const el = await openDemo(page, 'correct')
  await expectMirrored(el.nextArrow)
  await expectNotMirrored(el.bellIcon)
  await expectNotMirrored(el.searchIcon)
})

test('an onward arrow left unflipped is caught', async ({ page }) => {
  const el = await openDemo(page, 'broken')
  await expectCaught('arrow not mirrored', () => expectMirrored(el.nextArrow, failFast))
})

test('a bell icon flipped for no reason is caught', async ({ page }) => {
  const el = await openDemo(page, 'broken')
  await expectCaught('bell wrongly mirrored', () => expectNotMirrored(el.bellIcon, failFast))
})

test('the flip is read through ancestors, not only off the element', async ({ page }) => {
  const el = await openDemo(page, 'correct')
  // The rule is on the <svg>; applying a second flip to the button that contains it cancels it
  // out, which is what a blanket "[dir=rtl] button { transform: scaleX(-1) }" does in real CSS.
  await page.getByTestId('next-link').evaluate(node => node.style.setProperty('transform', 'scaleX(-1)'))
  await expectCaught('flip cancelled by an ancestor', () => expectMirrored(el.nextArrow, failFast))
  await page.getByTestId('next-link').evaluate(node => node.style.removeProperty('transform'))
  await expectMirrored(el.nextArrow)
  await test.step('the helper itself reports the sign', async () => {
    expect(await horizontalFlip(el.nextArrow)).toBe(-1)
    expect(await horizontalFlip(el.searchIcon)).toBe(1)
  })
})
