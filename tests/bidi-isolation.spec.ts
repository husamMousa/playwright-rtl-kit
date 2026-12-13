// Latin text inside an Arabic line has to be isolated, or the bidi algorithm is free to reorder
// it against its neighbours. A phone number is the clearest case: its groups are separated by
// spaces, and in a right-to-left paragraph those spaces resolve right to left, so the groups
// come out in the wrong order while every digit inside a group still looks fine.

import { expect, test } from '@playwright/test'
import { expectIsolated, expectRunReadsLtr, visualText } from '../src'
import { expectCaught, failFast, openDemo } from './support/demo'

const phone = '+962 79 123 4567'
const onScreen = phone.replace(/\s/g, '')

test('an isolated phone number keeps its groups in order', async ({ page }) => {
  const el = await openDemo(page, 'correct')
  await expect(el.phone).toHaveText(phone)
  await expectIsolated(el.phone, 'ltr')
  expect(await visualText(el.phone)).toBe(onScreen)
  await expectRunReadsLtr(el.phone, '123')
})

test('a phone number with no isolation is caught', async ({ page }) => {
  const el = await openDemo(page, 'broken')
  // The text is right; only the layout is wrong, which is why reading textContent cannot see it.
  await expect(el.phone).toHaveText(phone)
  await expectCaught('phone not isolated', () => expectIsolated(el.phone, 'ltr', failFast))
})

test('the groups of an unisolated number come out reordered on screen', async ({ page }) => {
  const el = await openDemo(page, 'broken')
  const shown = await visualText(el.phone)
  expect(shown, 'the unisolated number should not read the way it was written').not.toBe(onScreen)
  await test.info().attach('phone as written', { body: onScreen, contentType: 'text/plain' })
  await test.info().attach('phone as shown', { body: shown, contentType: 'text/plain' })
  // Every digit of a group is still left to right; it is the groups that moved.
  await expectRunReadsLtr(el.phone, '4567')
})
