# playwright-rtl-kit

[![tests](https://github.com/husamMousa/playwright-rtl-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/husamMousa/playwright-rtl-kit/actions/workflows/ci.yml)

Playwright assertions for right-to-left interfaces: a whole-page audit that finds every layout
pinned to a physical side, plus per-element checks for bidi isolation, on-screen reading order,
icon mirroring, logical spacing and digit systems.

Every check measures the rendered page, the computed styles and the positions of the glyphs that
were actually painted, so it holds whatever framework or component library produced the result.
The only dependency is `@playwright/test`, and `src/` can be copied into an existing suite as it
is.

The repository ships the proof with the code. Two copies of the same Arabic screen are in `demo/`:
one laid out correctly, one with six defects planted in it. Every assertion runs against both, and
each one has to pass on the correct page and report the defect on the broken page. If a check ever
stops catching its defect, CI goes red.

## The problem

`dir="rtl"` is the check almost every suite has, and it is the one thing the broken page gets
right. It declares `lang="ar"`, it declares `dir="rtl"`, its markup is well formed, and its Arabic
copy is correct. `expectDocumentDirection(page, 'rtl')` passes on it.

Here is the same component, same markup, same stylesheet, in both copies.

Correct:

![The correct page](docs/correct.png)

Broken:

![The broken page](docs/broken.png)

Six defects are planted in that copy. None of them is visible in the DOM, in a class name or in
the text content, and the first two are one slip seen from both sides:

| What went wrong | Why it happened | What catches it |
| --- | --- | --- |
| The arrow meaning "onward" still points the way it points in English | the flip was typed on the wrong icon class | `expectMirrored` |
| The notification bell is mirrored for no reason | the same slip, seen from the other side | `expectNotMirrored` |
| The phone number `+962 79 123 4567` is painted as `4567 123 79 962+` | no `<bdi dir="ltr">` around it | `expectIsolated`, `visualText` |
| The title's blocks are laid out in the opposite order, so the sentence starts at the far left | `direction: ltr` left on the heading from the English build | `expectReadingOrder` |
| One statistic shows `٤٨` while the others show `12` and `25%` | one number formatted on the server, the rest in the browser | `expectLatinDigits`, `expectSingleDigitSystem` |
| The sidebar sits on the left and covers the content | `left: 0` instead of `inset-inline-start: 0` | `expectAtInlineStart` |
| The bullet and its label touch, with the gap outside the pair | `margin-right` instead of `margin-inline-end` | `expectInlineGap` |

The pattern behind all of them is the same. In a right-to-left interface the text is usually
right. It is the geometry that is wrong, and geometry is produced at layout time by the bidi
algorithm and by CSS, after the DOM is settled. A test that reads `textContent`, an attribute or a
class cannot see any of it. `await expect(phone).toHaveText('+962 79 123 4567')` passes on the
broken page, which is exactly why the defect reaches production.

Four kinds of defect make up most of what ships:

**Directional isolation.** Latin text, numbers, dates and identifiers inside an Arabic line have to
be isolated, or the bidi algorithm is free to reorder them against their neighbours. A phone number
is the clearest case: its groups are separated by spaces, those spaces resolve to the paragraph's
direction, and the groups come out in reverse while every digit inside a group still looks correct.

**On-screen reading order.** A line of Arabic, English and a number is assembled at layout time.
Every word can be present and correct and the line can still be put on screen in an order nobody
reading that language would say. Worse, the result is not the English order either. On the
broken page `direction: ltr` splits the line into three blocks, مراجعة, Landing Page and
للعميل 4120, and each block keeps its own internal order: the last one stays a right-to-left
island, number and all. Only the order of the blocks flips, so the word the sentence starts with
becomes the leftmost thing on screen. Nothing is reversed and nothing is mangled, which is what
makes it easy to miss. You cannot reason this out from the markup. You have to measure it.

**Icon mirroring.** Icons that carry a direction (next, back, send, undo, reply) have to point the
other way; icons that do not (search, bell, check, close) have to be left alone. The flip can be
applied anywhere in the ancestor chain, including by a blanket rule that cancels a correct one out,
so the only reliable reading is the accumulated transform of the element and all of its parents.

**Digit systems.** Unicode has many sets of decimal digits. Arabic, Persian and Urdu interfaces end
up with two of them on one screen more often than with the wrong one, because one number came
formatted from the server and another from `Intl.NumberFormat`.

## The whole-page check

Start here, because it is the one assertion that works on a screen nobody has written
right-to-left tests for yet:

```ts
await expectMirrorsCleanly(page)
```

A layout built with logical properties is its own mirror. Flip the document's direction and every
box lands exactly on its reflection, because `margin-inline-start` and `inset-inline-start` know
which way the line runs. A layout built with `margin-left`, `left`, `padding-right`,
`text-align: left` or `float: left` does not move, because those properties do not.

So the audit measures every element, flips `<html>`, measures again, and reports whatever did not
land on its reflection. One call covers the whole class of defect without an assertion written per
element.

"Exactly" is not a figure of speech. On the correct demo page, in both Chromium and WebKit, every
element lands on its mirror with an offset of **0px**. There is nothing approximate about it, which
is what makes a 2px default tolerance generous rather than lenient.

It then reads the page's own stylesheets to name the rule behind each finding, so the failure tells
a developer which line of CSS to change:

```
3 element(s) did not mirror when the document direction was flipped:

.sidebar { left: 0px }  in broken.css
    use instead: inset-inline-start or inset-inline-end
    pins 1 element:
      aside[data-testid="sidebar"]  1056px off (x=0, mirror would be x=1056)

.bullet { margin-right: 12px }  in broken.css
    use instead: margin-inline-start or margin-inline-end
    pins 2 elements:
      span[data-testid="bullet"]  12px off (x=982, mirror would be x=994)
      span.bullet  12px off (x=982, mirror would be x=994)
```

Findings are grouped by cause and collapsed by containment. One rule that pins fifty list items is
printed once with the fifty listed under it, and a container that moved does not report its
children as well, because they were only carried along.

`mirrorReport(page, options)` returns the findings as data if you want to do something else with
them. Both take:

```ts
await expectMirrorsCleanly(page, {
  tolerance: 2,                      // pixels an element may sit from its reflection
  ignore: ['.leaflet-container'],    // things allowed not to mirror, with their contents
  within: 'main',                    // audit one region instead of the whole body
  explain: true,                     // look through the stylesheets for the cause
  includeInline: false               // see the note below
})
```

An element can also opt out in the markup with `data-rtl-ignore`, which is the right place for it
when the exception belongs to the component rather than to the test.

The audit leaves the page exactly as it found it, direction and layout, and the suite asserts that
too.

### What it does not audit, and why

Inline level boxes are skipped by default. The mirror principle holds for box layout, not for the
bidi reordering that happens inside a line. An Arabic name sitting in an English sentence
legitimately lands somewhere other than its reflection when the paragraph direction flips, because
the whole line is reassembled by the bidi algorithm, not merely moved. Reporting that would be
reporting correct behaviour as a defect.

Inline spacing is what `expectInlineGap` is for, and inline ordering is what `expectReadingOrder`
is for. If you want the audit to include inline boxes anyway, pass `includeInline: true` and expect
to need a longer `ignore` list.

The inside of an `<svg>` is skipped for the same kind of reason: an icon is drawn in its own
coordinate system and is not meant to mirror internally. The `<svg>` element's own box is still
measured, and `expectMirrored` is what checks whether the icon itself was flipped.

## The assertions

```ts
import { expectReadingOrder, expectIsolated } from './rtl-kit'
```

### Page direction and placement

`expectDocumentDirection(page, dir)` checks `dir` on `<html>` and the direction the body actually
computes. It is the floor, not the ceiling: it is the one check the broken page passes.

```ts
await expectDocumentDirection(page, 'rtl')
```

`expectAtInlineStart(page, locator, dir)` and `expectAtInlineEnd(page, locator, dir)` check which
half of the viewport an element was drawn in, in logical terms: the start is the right in RTL and
the left in LTR. This is what catches a `left: 0` that should have been `inset-inline-start: 0`.

```ts
await expectAtInlineStart(page, page.getByRole('navigation'), 'rtl')
```

`horizontalSide(page, locator)` returns `'left'` or `'right'` if you want the raw answer.

### Icon mirroring

`expectMirrored(locator)` and `expectNotMirrored(locator)` read the accumulated horizontal flip of
the element and every ancestor, combining `transform` and the individual `scale` property, so it
does not matter at which level the flip was written.

```ts
await expectMirrored(nextButton.locator('svg'))      // an arrow that means "onward"
await expectNotMirrored(searchButton.locator('svg')) // an icon with no direction
```

Both retry, and both take `{ timeout }` for the cases where you expect them to fail fast.
`horizontalFlip(locator)` returns `-1` or `1` directly.

### Bidi isolation

`expectIsolated(locator, dir)` checks that an element is a real isolation boundary: that it
computes the direction you asked for, and that its `unicode-bidi` is one of `isolate`,
`isolate-override` or `plaintext`. A `<bdi>` and an element with a `dir` attribute both qualify; a
plain `<span>` does not, however right its text is.

```ts
await expectIsolated(page.getByTestId('phone'), 'ltr')
await expectIsolated(page.getByTestId('customer-name'), 'rtl') // an Arabic name in an English line
```

### Reading order

`visualText(locator)` returns the element's characters in the order they appear on screen, left to
right, whitespace dropped. It is the sharpest tool here, because it compares what was written to
what was painted:

```ts
expect(await visualText(phone)).toBe('+962791234567')
// on the broken page this returns "456712379962+"
```

`expectReadingOrder(locator, runs, dir)` takes the pieces of one line in logical order, the order a
reader of that language says them in, and checks that they were laid out that way:

```ts
await expectReadingOrder(title, ['مراجعة', 'Landing Page', 'للعميل', '4120'], 'rtl')
```

Everything in this group is line aware. Text that wraps is read line by line from the top, and
only within a line does right to left apply, which is how a person reads it. `visualLines(locator)`
returns one string per rendered line if you want them apart, and a run that wrapped across two
lines is still checked correctly.

`expectRunReadsLtr(locator, run)` checks that one run of Latin letters or digits reads left to
right inside itself, wherever on the line it ended up. Use it next to `expectReadingOrder` to tell
the two failures apart: a line assembled in the wrong order, and a run that was itself reversed.

```ts
await expectRunReadsLtr(title, 'Landing Page')
```

`runBox(locator, run)` gives the left and right edge of a run, and `characterBoxes(locator)` gives
every visible character with its position, if you need to measure something this file does not
cover.

### Spacing in reading order

`expectInlineGap(first, second, dir, minimum)` measures the space between two elements of one line
in reading order. A gap written as `margin-left` instead of `margin-inline-end` lands outside the
pair in Arabic, and this measurement drops to zero.

```ts
await expectInlineGap(bullet, label, 'rtl', 8)
// "expected at least 8px between the two elements reading rtl, measured 0px"
```

`inlineGap(first, second, dir)` returns the number, and `inlineOffsets(locator, dir)` returns the
element's distance to its parent's content box as `{ start, end }`.

### Digit systems

`expectLatinDigits(locator)` asserts every number in the element's text uses `0-9`. Use it when the
project standardises on Latin digits.

```ts
await expectLatinDigits(page.locator('body'))
```

`expectSingleDigitSystem(locator)` asserts the element uses one decimal digit set, whichever it is.
Use it when Arabic-Indic digits are intended: the defect is then not the digits but two systems on
one screen.

```ts
await expectSingleDigitSystem(page.locator('body'))
```

`nonLatinDigits(text)` and `digitSystems(text)` are plain functions over a string, so they can be
unit tested without a browser.

## The same checks as matchers

Every assertion also exists as a Playwright matcher. Import `expect` from the kit instead of from
`@playwright/test` and you get Playwright's own matchers plus these:

```ts
import { test } from '@playwright/test'
import { expect } from './rtl-kit'

await expect(page).toMirrorCleanly()
await expect(nextIcon).toBeMirrored()
await expect(bellIcon).not.toBeMirrored()
await expect(phone).toBeIsolated('ltr')
await expect(title).toReadInOrder(['مراجعة', 'Landing Page', '4120'], 'rtl')
await expect(title).toReadLeftToRight('Landing Page')
await expect(sidebar).toBeAtInlineStart('rtl')
await expect(bullet).toBeSpacedFrom(label, 'rtl', 8)
await expect(page.locator('body')).toUseLatinDigits()
await expect(page.locator('body')).toUseOneDigitSystem()
```

`.not` works on all of them, which is how an icon that must not flip is written. The matchers and
the plain functions are the same code and the same failure messages, so use whichever reads better
in your suite.

The messages are written for the person who has to fix the defect, not for the person who wrote
the test:

```
Expected the element to be an isolated ltr run, but it computes direction: rtl and
unicode-bidi: normal. Wrap it in <bdi dir="ltr">, or give it a dir attribute, so the
text around it cannot reorder it.
```

## Running it

```
npm ci
npx playwright install chromium firefox webkit
npm test
```

`npm test` starts `demo/serve.mjs`, a dependency-free static server for the demo pages, and runs
the suite on Chromium, Firefox and WebKit. There is no database, no API and no build step, so a
full three-browser run takes about two minutes.

```
npm test -- --project=chromium   one browser
npm run test:headed              watch it in a window
npm run report                   open the HTML report of the last run
npm run serve                    serve the demo pages on their own, at :4173
npm run typecheck                tsc --noEmit
npm run screenshots              regenerate the images in docs/ from the pages
```

CI runs the three browsers as a matrix, uploads the HTML report for every run and the traces when
a run fails. A green report is worth opening: each test that catches a planted defect attaches the
message the assertion produced, so the report shows, in the assertion's own words, what each
defect looks like when it is found.

## Using it in your project

Copy `src/` into your test folder. Nothing in it knows about the demo pages:

```
cp -r src your-app/e2e/rtl-kit
```

Then write against your own screens:

```ts
import { expect, test } from '@playwright/test'
import {
  expectDocumentDirection, expectIsolated, expectMirrorsCleanly, expectReadingOrder, visualText
} from './rtl-kit'

test('the invoice screen reads correctly in Arabic', async ({ page }) => {
  await page.goto('/invoices/1042')
  await expectDocumentDirection(page, 'rtl')

  // One line that covers the whole screen, before any element is named.
  await expectMirrorsCleanly(page)

  const total = page.getByTestId('invoice-total')
  await expectIsolated(total.locator('bdi'), 'ltr')
  expect(await visualText(total)).toContain('1,240.00')

  await expectReadingOrder(page.getByRole('heading', { level: 1 }), ['فاتورة', 'Acme Corp', '1042'], 'rtl')
})
```

Two things are worth copying along with the code. The first is the habit of asserting the negative
case: `expectNotMirrored` on an icon that must not flip is as useful as `expectMirrored` on one
that must. The second is the shape of `demo/`: keeping a deliberately broken copy of a screen, and
asserting that your checks fail on it, is the only way to know that a green suite means anything.

## What a failure looks like

These are the real messages, from a run of the correct page's assertions against the broken page.

```
  1) the onward arrow is mirrored

    Error: expected the element to be mirrored
    expect(received).toBe(expected) // Object.is equality
    Expected: -1
    Received: 1

  2) the phone number keeps its groups in order

    Error: expect(received).toBe(expected) // Object.is equality
    Expected: "+962791234567"
    Received: "456712379962+"

  3) the title reads right to left

    Error: "Landing Page" should come after "مراجعة" reading rtl
    Expected: true
    Received: false

  4) every number uses Latin digits

    Error: non-Latin digits in the text
    - Array []
    + Array [
    +   "٤",
    +   "٨",
    + ]

  5) the sidebar sits at the start of the line

    Error: expected the element at the inline start of an rtl page
    Expected: "right"
    Received: "left"

  6) the bullet is spaced from its label

    Error: expected at least 8px between the two elements reading rtl, measured 0px
    expect(received).toBeGreaterThanOrEqual(expected)
    Expected: >= 8
    Received:    0
```

And from the whole-page audit, which names the CSS rule rather than the element:

```
  7) the page is its own mirror

    Error:
    3 element(s) did not mirror when the document direction was flipped:

    .sidebar { left: 0px }  in broken.css
        use instead: inset-inline-start or inset-inline-end
        pins 1 element:
          aside[data-testid="sidebar"]  1056px off (x=0, mirror would be x=1056)

    .bullet { margin-right: 12px }  in broken.css
        use instead: margin-inline-start or margin-inline-end
        pins 2 elements:
          span[data-testid="bullet"]  12px off (x=982, mirror would be x=994)
          span.bullet  12px off (x=982, mirror would be x=994)
```

The useful part is that each message names the defect rather than a selector. "Received: 1" on a
mirroring check tells a developer the arrow was not flipped. `"456712379962+"` tells them the phone
number lost its isolation, and shows them what the user saw.

## What this does not do

It does not render-compare. There are no reference images, so it will not tell you that a font is
wrong or that a shadow moved. It measures the properties that have a correct answer in a
right-to-left layout, and leaves the rest alone.

It does not check translation quality, pluralisation or tone. It checks that whatever string the
interface produced was laid out the way that language is read.

One measurement has a known engine difference. `characterBoxes` asks the browser for a rectangle
per character, and inside a single mixed-direction run WebKit can report overlapping rectangles for
adjacent characters where Chromium and Firefox separate them. `visualText` and `expectReadingOrder`
are unaffected across runs that the bidi algorithm actually separates, which is what you assert in
practice. If you find yourself asserting the order of two runs that the engine treats as one block,
assert their contents instead.

## Layout

```
src/
  mirror-audit.ts   the whole-page check and the stylesheet scan that explains its findings
  reading-order.ts  character positions, visual text, run order, all line aware
  isolation.ts      bidi isolation
  mirroring.ts      the accumulated horizontal flip of an element and its ancestors
  spacing.ts        gaps measured in reading order
  direction.ts      document direction and inline placement
  digits.ts         digit systems
  matchers.ts       the same checks as Playwright matchers
  index.ts          everything, re-exported
demo/             correct.html, broken.html, english.html, one shared stylesheet, a static server
tests/            the suite: every assertion against the correct page and against the broken one
docs/             the screenshots used above, regenerated by tools/screenshots.mjs
```

`demo/english.html` is the same component and the same stylesheet in English. It is there because
every assertion takes the direction as an argument, and a kit that only works one way is a kit that
hardcoded its answers. The suite asserts the English page from the other side: the sidebar on the
left, the arrow not mirrored, an Arabic customer name isolated as a right-to-left run inside a
left-to-right line, and the Arabic expectations failing when they are applied to it.

## License

MIT. See [LICENSE](LICENSE).
