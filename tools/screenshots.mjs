// Regenerates the screenshots in docs/ from the demo pages, so the README cannot drift away
// from what the pages actually render:
//
//   npm run serve          in one terminal
//   npm run screenshots    in another

import { chromium } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const base = process.env.BASE_URL ?? `http://127.0.0.1:${process.env.PORT ?? 4173}`
const out = fileURLToPath(new URL('../docs/', import.meta.url))

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1280, height: 540 } })

for (const name of ['correct', 'broken', 'english']) {
  await page.goto(`${base}/${name}.html`)
  await page.locator('.card').waitFor()
  await page.evaluate(() => document.fonts.ready.then(() => true))
  await page.screenshot({ path: `${out}${name}.png` })
  console.log(`docs/${name}.png`)
}

await browser.close()
