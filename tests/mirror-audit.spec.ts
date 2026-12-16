// The whole-page check. A layout written with logical properties is its own mirror: flip the
// document's direction and every box lands on its reflection. Anything pinned with a physical
// property stays where it was, and that is what this finds, without an assertion per element.

import { expect, test } from '@playwright/test'
import { describeReport, expectMirrorsCleanly, mirrorReport } from '../src'
import { expectCaught, openDemo } from './support/demo'

test('the correct page is its own mirror', async ({ page }) => {
  await openDemo(page, 'correct')
  await expectMirrorsCleanly(page)
})

test('the English page is its own mirror as well', async ({ page }) => {
  await openDemo(page, 'english')
  // The same stylesheet, laid out the other way. A page that only mirrors in one language is a
  // page whose answers were hardcoded.
  await expectMirrorsCleanly(page)
})

test('the broken page is caught, and the failure names the CSS rule', async ({ page }) => {
  await openDemo(page, 'broken')
  const message = await expectCaught('page does not mirror', () => expectMirrorsCleanly(page))

  expect(message, 'the element').toContain('sidebar')
  expect(message, 'the rule that pinned it').toContain('left: 0px')
  expect(message, 'the stylesheet it came from').toContain('broken.css')
  expect(message, 'what to write instead').toContain('inset-inline-start')
})

test('both physical rules are found, each named with its own cause', async ({ page }) => {
  await openDemo(page, 'broken')
  const findings = await mirrorReport(page)

  const sidebar = findings.find(finding => finding.selector.includes('sidebar'))
  expect(sidebar, 'the sidebar pinned with left: 0').toBeDefined()
  expect(sidebar!.causes[0]).toMatchObject({ rule: '.sidebar', property: 'left', stylesheet: 'broken.css' })

  const bullets = findings.filter(finding => finding.selector.includes('span'))
  expect(bullets.length, 'one finding per bullet carrying the margin').toBeGreaterThan(0)
  expect(bullets[0]!.causes[0]).toMatchObject({ rule: '.bullet', property: 'margin-right' })

  // One rule, however many elements it pins, is read once.
  const report = describeReport(findings)
  expect(report.match(/margin-right/g) ?? [], 'the rule is printed once, not once per element')
    .toHaveLength(1)
})

test('a container that moves does not report its children as well', async ({ page }) => {
  await openDemo(page, 'broken')
  const findings = await mirrorReport(page)
  const sidebar = findings.find(finding => finding.selector.includes('sidebar'))!

  // The nav and the links inside the sidebar are off their reflection too, because the sidebar
  // carried them. Reporting them would turn one defect into a page of noise.
  const inside = findings.filter(finding => finding.path.startsWith(`${sidebar.path} > `))
  expect(inside.map(finding => finding.selector), 'children are carried, not reported').toEqual([])
})

test('known exceptions can be left out', async ({ page }) => {
  await openDemo(page, 'broken')
  // Real pages have elements that are allowed not to mirror, an embedded map or a code block.
  // With both offenders excused, nothing else on the broken page is pinned.
  await expectMirrorsCleanly(page, { ignore: ['.sidebar', '.bullet'] })
})

test('the audit leaves the page exactly as it found it', async ({ page }) => {
  const el = await openDemo(page, 'correct')
  const before = await el.sidebar.boundingBox()

  await mirrorReport(page)

  await expect(page.locator('html'), 'the direction is put back').toHaveAttribute('dir', 'rtl')
  expect(await el.sidebar.boundingBox(), 'and the layout with it').toEqual(before)
})
