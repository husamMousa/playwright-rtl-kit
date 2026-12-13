// The same assertions, the same stylesheet and the same component in English. Every check takes
// the direction as an argument, so this file is the other half of the proof: the kit is not a
// set of rules that assume right to left.

import { test } from '@playwright/test'
import {
  expectAtInlineEnd,
  expectAtInlineStart,
  expectDocumentDirection,
  expectInlineGap,
  expectIsolated,
  expectLatinDigits,
  expectMirrored,
  expectNotMirrored,
  expectReadingOrder
} from '../src'
import { expectCaught, failFast, openDemo } from './support/demo'

test('the English page runs left to right, start to end', async ({ page }) => {
  const el = await openDemo(page, 'english')
  await expectDocumentDirection(page, 'ltr')
  await expectAtInlineStart(page, el.sidebar, 'ltr')
  await expectInlineGap(el.bullet, el.metaLabel, 'ltr', 8)
  await expectLatinDigits(el.body)
})

test('the arrow that is mirrored in Arabic is not mirrored here', async ({ page }) => {
  const el = await openDemo(page, 'english')
  await expectNotMirrored(el.nextArrow)
  await expectNotMirrored(el.bellIcon)
})

test('an Arabic customer name is an isolated right-to-left run inside the line', async ({ page }) => {
  const el = await openDemo(page, 'english')
  await expectIsolated(el.customer, 'rtl')
  await expectReadingOrder(el.cardTitle, ['Review', 'Landing Page', 'for', 'مؤسسة الندى', '4120'], 'ltr')
  // The isolated run sits in the line as one block, and reads right to left inside itself.
  await expectReadingOrder(el.customer, ['مؤسسة', 'الندى'], 'rtl')
})

test('the direction argument is not decoration', async ({ page }) => {
  const el = await openDemo(page, 'english')
  // Asking for the Arabic layout on the English page has to fail, or the assertions would be
  // passing for reasons of their own.
  await expectCaught('sidebar expected on the Arabic side', () => expectAtInlineStart(page, el.sidebar, 'rtl'))
  await expectCaught('arrow expected mirrored on an English page', () =>
    expectMirrored(el.nextArrow, failFast))
  await expectAtInlineEnd(page, el.sidebar, 'rtl')
})
