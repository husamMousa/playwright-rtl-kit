// The matcher form of every check. Importing `expect` from the kit gives Playwright's own
// matchers plus these, so a suite can read as one thing rather than two.

import { test } from '@playwright/test'
import { expect } from '../src'
import { expectCaught, failFast, openDemo } from './support/demo'

test('the correct page passes every matcher', async ({ page }) => {
  const el = await openDemo(page, 'correct')

  await expect(page).toMirrorCleanly()
  await expect(el.nextArrow).toBeMirrored()
  await expect(el.bellIcon).not.toBeMirrored()
  await expect(el.phone).toBeIsolated('ltr')
  await expect(el.cardTitle).toReadInOrder(['مراجعة', 'Landing Page', 'للعميل', '4120'], 'rtl')
  await expect(el.cardTitle).toReadLeftToRight('Landing Page')
  await expect(el.sidebar).toBeAtInlineStart('rtl')
  await expect(el.bullet).toBeSpacedFrom(el.metaLabel, 'rtl', 8)
  await expect(el.body).toUseLatinDigits()
  await expect(el.body).toUseOneDigitSystem()
})

test('the English page passes the same matchers from the other side', async ({ page }) => {
  const el = await openDemo(page, 'english')

  await expect(page).toMirrorCleanly()
  await expect(el.nextArrow).not.toBeMirrored()
  await expect(el.customer).toBeIsolated('rtl')
  await expect(el.sidebar).toBeAtInlineStart('ltr')
  await expect(el.sidebar).not.toBeAtInlineEnd('ltr')
  await expect(el.bullet).toBeSpacedFrom(el.metaLabel, 'ltr', 8)
})

test('every matcher reports its defect on the broken page', async ({ page }) => {
  const el = await openDemo(page, 'broken')

  await expectCaught('page does not mirror', () => expect(page).toMirrorCleanly())
  await expectCaught('arrow not mirrored', () => expect(el.nextArrow).toBeMirrored(failFast))
  await expectCaught('bell wrongly mirrored', () => expect(el.bellIcon).not.toBeMirrored(failFast))
  await expectCaught('phone not isolated', () => expect(el.phone).toBeIsolated('ltr', failFast))
  await expectCaught('title out of order', () =>
    expect(el.cardTitle).toReadInOrder(['مراجعة', 'Landing Page', 'للعميل', '4120'], 'rtl'))
  await expectCaught('sidebar on the wrong side', () => expect(el.sidebar).toBeAtInlineStart('rtl'))
  await expectCaught('bullet touching its label', () => expect(el.bullet).toBeSpacedFrom(el.metaLabel, 'rtl', 8))
  await expectCaught('non-Latin digits', () => expect(el.body).toUseLatinDigits())
  await expectCaught('two digit systems', () => expect(el.body).toUseOneDigitSystem())
})

test('a matcher failure says what to do, not only what was measured', async ({ page }) => {
  const el = await openDemo(page, 'broken')

  const isolation = await expectCaught('phone not isolated', () => expect(el.phone).toBeIsolated('ltr', failFast))
  expect(isolation, 'it should name the fix').toContain('<bdi dir="ltr">')

  const mirroring = await expectCaught('arrow not mirrored', () => expect(el.nextArrow).toBeMirrored(failFast))
  expect(mirroring, 'it should say what a directional icon is for').toContain('point the other way')
})
