// The demo pages and the handful of elements the tests measure, in one place.

import { expect, test, type Locator, type Page } from '@playwright/test'

export type DemoPage = 'correct' | 'broken' | 'english'

/** Opens one of the demo pages and waits for its layout to settle. */
export async function openDemo(page: Page, name: DemoPage): Promise<Elements> {
  await page.goto(`/${name}.html`)
  await page.locator('.card').waitFor()
  await page.evaluate(() => document.fonts.ready.then(() => true))
  return elements(page)
}

export interface Elements {
  sidebar: Locator
  cardTitle: Locator
  summary: Locator
  bullet: Locator
  metaLabel: Locator
  phone: Locator
  customer: Locator
  doneCount: Locator
  totalCount: Locator
  body: Locator
  nextArrow: Locator
  bellIcon: Locator
  searchIcon: Locator
}

function elements(page: Page): Elements {
  const at = (id: string) => page.getByTestId(id)
  return {
    sidebar: at('sidebar'),
    cardTitle: at('card-title'),
    summary: at('summary'),
    bullet: at('bullet'),
    metaLabel: at('meta-label'),
    phone: at('phone'),
    customer: at('customer'),
    doneCount: at('done-count'),
    totalCount: at('total-count'),
    body: page.locator('body'),
    nextArrow: at('next-link').locator('.icon-arrow'),
    bellIcon: at('bell-button').locator('.icon-bell'),
    searchIcon: at('search-button').locator('.icon-search')
  }
}

/**
 * Runs an assertion that is expected to fail, and returns the message it failed with. This is
 * how the suite proves a check has teeth: the same assertion that passes on correct.html has to
 * report the defect on broken.html, rather than passing quietly on both.
 *
 * The message is attached to the report, so the HTML report of a green run still shows, in the
 * assertion's own words, what each planted defect looks like when it is caught.
 */
export async function expectCaught(what: string, assertion: () => Promise<unknown>): Promise<string> {
  let failure: Error | undefined
  try {
    await assertion()
  } catch (caught) {
    failure = caught as Error
  }
  expect(failure, `${what}: the assertion passed on the broken page, so it does not catch the defect`)
    .toBeDefined()
  const message = failure!.message
  await test.info().attach(`caught: ${what}`, { body: message, contentType: 'text/plain' })
  return message
}

/** A short timeout for assertions that are meant to fail: there is nothing to wait for. */
export const failFast = { timeout: 1_000 }
