// Arabic interfaces end up with two sets of digits on one screen more often than with the wrong
// set: one number formatted on the server, another by Intl.NumberFormat in the browser. Reading
// the rendered text catches both cases.

import { expect, test } from '@playwright/test'
import { digitSystems, expectLatinDigits, expectSingleDigitSystem, nonLatinDigits } from '../src'
import { expectCaught, openDemo } from './support/demo'

test('every number on the correct page uses Latin digits', async ({ page }) => {
  const el = await openDemo(page, 'correct')
  await expectLatinDigits(el.body)
  await expectSingleDigitSystem(el.body)
})

test('an Arabic-Indic number among Latin ones is caught', async ({ page }) => {
  const el = await openDemo(page, 'broken')
  await expect(el.totalCount).toHaveText('٤٨')
  const message = await expectCaught('non-Latin digits', () => expectLatinDigits(el.body))
  expect(message, 'the failure should name the digits it found').toContain('٤')
})

test('two digit systems on one screen are caught even where both are allowed', async ({ page }) => {
  const el = await openDemo(page, 'broken')
  await expectCaught('two digit systems', () => expectSingleDigitSystem(el.body))
  expect(digitSystems(await el.body.innerText())).toEqual(['0', '٠'])
})

test('the text helpers answer on their own, without a page', () => {
  expect(nonLatinDigits('12 من ٤٨')).toEqual(['٤', '٨'])
  expect(nonLatinDigits('12 of 48')).toEqual([])
  expect(digitSystems('۱۲ و ٤٨ و 9')).toEqual(['۰', '٠', '0'])
  expect(digitSystems('no digits here')).toEqual([])
})
