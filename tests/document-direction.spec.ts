// dir="rtl" is the check everyone writes, and it is the one defect-free part of broken.html.
// Both pages pass this file. Everything the other files measure is what dir="rtl" does not tell
// you.

import { expect, test } from '@playwright/test'
import { expectDocumentDirection } from '../src'
import { openDemo } from './support/demo'

test('the correct page declares and computes right to left', async ({ page }) => {
  await openDemo(page, 'correct')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar')
  await expectDocumentDirection(page, 'rtl')
})

test('the broken page declares and computes right to left as well', async ({ page }) => {
  await openDemo(page, 'broken')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar')
  // Passing this is exactly why the six defects on this page reach production.
  await expectDocumentDirection(page, 'rtl')
})
