// Digit systems. Unicode has many sets of decimal digits, and Arabic, Persian and Urdu
// interfaces routinely end up showing two of them on one screen: one set rendered by the server,
// another by Intl.NumberFormat in the browser.

import { expect, type Locator } from '@playwright/test'

/** Digits that are not 0-9 (Arabic-Indic ٠-٩, Persian ۰-۹ and any other script's). */
export function nonLatinDigits(text: string): string[] {
  return [...text.matchAll(/\p{Nd}/gu)].map(match => match[0]).filter(digit => !/[0-9]/.test(digit))
}

/** Every number in the element's text uses Latin digits (0-9). */
export async function expectLatinDigits(locator: Locator): Promise<void> {
  const text = await locator.innerText()
  expect(nonLatinDigits(text), 'non-Latin digits in the text').toEqual([])
}

/**
 * The zero of the digit's own set. Every set of decimal digits in Unicode is ten contiguous
 * codepoints starting at its zero, so walking down while the codepoints are still digits finds
 * it without a table.
 */
function digitZero(digit: string): string {
  let zero = digit.codePointAt(0)!
  while (zero - 1 >= 0 && digit.codePointAt(0)! - zero < 9 && /\p{Nd}/u.test(String.fromCodePoint(zero - 1))) {
    zero--
  }
  return String.fromCodePoint(zero)
}

/**
 * The decimal digit sets the text uses, one zero per set, in the order they first appear.
 * "٤٨ of 60" gives ['٠', '0']: Arabic-Indic and Latin are two different sets.
 */
export function digitSystems(text: string): string[] {
  const zeros = new Set<string>()
  for (const [digit] of text.matchAll(/\p{Nd}/gu)) {
    zeros.add(digitZero(digit!))
  }
  return [...zeros]
}

/**
 * The element shows numbers in one digit system only. Use this instead of `expectLatinDigits`
 * when a project does show Arabic-Indic digits on purpose: the defect is then not the digits
 * themselves but two systems on one screen.
 */
export async function expectSingleDigitSystem(locator: Locator): Promise<void> {
  const text = await locator.innerText()
  const systems = digitSystems(text)
  expect(systems.length, `expected one digit system, found ${systems.length}: ${systems.join(' ')}`)
    .toBeLessThanOrEqual(1)
}
