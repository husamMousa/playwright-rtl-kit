// The whole-page check: a correctly built interface is its own mirror.
//
// If every inline offset in a stylesheet is logical, then flipping the document's direction
// produces the exact horizontal mirror of the layout. Every box lands where its reflection was.
// Anything written with a physical property (margin-left, left, padding-right, text-align: left,
// float) stays put instead, because those properties do not know which way the line runs.
//
// So the audit measures every element, flips <html>, measures again, and reports whatever did not
// move to its reflection. One call finds the whole class of defect, on a page it has never seen,
// without a single assertion written per element.
//
// It then reads the page's own stylesheets to name the rule that most likely caused each one, so
// the failure says which line of CSS to change rather than which pixel was wrong.

import { expect, type Page } from '@playwright/test'
import type { Direction } from './types'

export interface MirrorOptions {
  /** How far, in pixels, an element may sit from its mirror position. Default 2. */
  tolerance?: number
  /** CSS selectors to leave out, along with everything inside them. */
  ignore?: string[]
  /** Audit only inside this selector. Defaults to the whole body. */
  within?: string
  /** Look through the page's stylesheets for the rule behind each finding. Default true. */
  explain?: boolean
  /**
   * Also audit inline level boxes. Off by default, and worth understanding before turning on:
   * the mirror principle holds for box layout, not for the bidi reordering that happens inside a
   * line. An inline run of Arabic sitting in an English sentence legitimately lands somewhere
   * other than its reflection when the paragraph direction flips, because the whole line is
   * reassembled. Inline spacing is what expectInlineGap is for.
   */
  includeInline?: boolean
}

export interface CssCause {
  /** The selector of the rule, as written. */
  rule: string
  /** The physical property it sets, and to what. */
  property: string
  value: string
  /** The stylesheet it came from, or "style attribute" for an inline one. */
  stylesheet: string
  /** The logical property to use instead. */
  suggestion: string
}

export interface MirrorFinding {
  /** A readable name for the element, such as `aside.sidebar` or `span[data-testid="bullet"]`. */
  selector: string
  /** The exact path to it, usable with page.locator(). */
  path: string
  /** The start of its text, for orientation. */
  text: string
  /** How far it sits from its mirror position, in pixels. */
  offset: number
  /** How much its width changed, in pixels. */
  widthDelta: number
  before: { left: number, width: number }
  after: { left: number, width: number }
  expectedLeft: number
  causes: CssCause[]
}

interface Measurement {
  frame: number
  elements: { path: string, selector: string, text: string, left: number, right: number, width: number }[]
}

const LOGICAL: Record<string, string> = {
  'margin-left': 'margin-inline-start or margin-inline-end',
  'margin-right': 'margin-inline-start or margin-inline-end',
  'padding-left': 'padding-inline-start or padding-inline-end',
  'padding-right': 'padding-inline-start or padding-inline-end',
  left: 'inset-inline-start or inset-inline-end',
  right: 'inset-inline-start or inset-inline-end',
  'border-left-width': 'border-inline-start-width or border-inline-end-width',
  'border-right-width': 'border-inline-start-width or border-inline-end-width',
  'text-align': 'text-align: start or text-align: end',
  float: 'float: inline-start or float: inline-end',
  clear: 'clear: inline-start or clear: inline-end'
}

/** Measures every element's box, relative to the document's own frame. */
async function measure(
  page: Page,
  within: string | undefined,
  ignore: string[],
  includeInline: boolean
): Promise<Measurement> {
  return page.evaluate(({ within, ignore, includeInline }) => {
    const path = (element: Element): string => {
      const parts: string[] = []
      for (let node: Element | null = element; node && node !== document.documentElement; node = node.parentElement) {
        const parent = node.parentElement
        if (!parent) {
          break
        }
        const index = Array.prototype.indexOf.call(parent.children, node) + 1
        parts.unshift(`${node.tagName.toLowerCase()}:nth-child(${index})`)
      }
      return parts.join(' > ')
    }

    const name = (element: Element): string => {
      const testId = element.getAttribute('data-testid')
      if (testId) {
        return `${element.tagName.toLowerCase()}[data-testid="${testId}"]`
      }
      const id = element.id ? `#${element.id}` : ''
      const className = element.classList[0] ? `.${element.classList[0]}` : ''
      return `${element.tagName.toLowerCase()}${id}${className}`
    }

    // The <html> box, not the viewport: a right-to-left document can put its scrollbar on the
    // other side, and measuring inside this frame cancels that out.
    const frame = document.documentElement.getBoundingClientRect()
    const scope = within ? document.querySelector(within) : document.body
    if (!scope) {
      throw new Error(`mirror audit: nothing matches "${within}"`)
    }

    const skip = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'TITLE', 'HEAD', 'BR', 'NOSCRIPT'])
    const elements: Measurement['elements'] = []

    for (const element of [scope, ...scope.querySelectorAll('*')]) {
      if (skip.has(element.tagName)) {
        continue
      }
      if (element.closest('[data-rtl-ignore]')) {
        continue
      }
      if (ignore.some((selector) => {
        try {
          return element.matches(selector) || !!element.closest(selector)
        } catch {
          return false
        }
      })) {
        continue
      }
      const box = element.getBoundingClientRect()
      if (box.width === 0 || box.height === 0) {
        continue
      }
      // The inside of an icon is drawn in its own coordinate system and is not meant to mirror.
      // The <svg> element itself still is, and is still measured.
      if ((element as SVGElement).ownerSVGElement) {
        continue
      }
      const style = getComputedStyle(element)
      if (style.visibility === 'hidden' || style.display === 'contents') {
        continue
      }
      if (!includeInline && style.display.startsWith('inline')) {
        continue
      }
      elements.push({
        path: path(element),
        selector: name(element),
        text: (element.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40),
        left: box.left - frame.left,
        right: box.right - frame.left,
        width: box.width
      })
    }

    return { frame: frame.width, elements }
  }, { within, ignore, includeInline })
}

/** Reads the page's own stylesheets for physical properties that apply to the given elements. */
async function explainFindings(page: Page, paths: string[]): Promise<Record<string, CssCause[]>> {
  return page.evaluate(({ paths, logical }) => {
    const pairs: [string, string][] = [
      ['margin-left', 'margin-right'],
      ['padding-left', 'padding-right'],
      ['left', 'right'],
      ['border-left-width', 'border-right-width']
    ]
    const causes: Record<string, CssCauseLite[]> = {}
    interface CssCauseLite {
      rule: string
      property: string
      value: string
      stylesheet: string
      suggestion: string
    }

    const elements = paths
      .map(path => ({ path, element: document.querySelector(path) }))
      .filter((entry): entry is { path: string, element: Element } => !!entry.element)

    const physicalOf = (style: CSSStyleDeclaration): { property: string, value: string }[] => {
      const found: { property: string, value: string }[] = []
      for (const [leftSide, rightSide] of pairs) {
        const left = style.getPropertyValue(leftSide)
        const right = style.getPropertyValue(rightSide)
        if ((left || right) && left !== right) {
          found.push({ property: left ? leftSide : rightSide, value: left || right })
        }
      }
      for (const property of ['text-align', 'float', 'clear']) {
        const value = style.getPropertyValue(property)
        if (value === 'left' || value === 'right') {
          found.push({ property, value })
        }
      }
      return found
    }

    const record = (path: string, cause: CssCauseLite) => {
      const list = causes[path] ?? (causes[path] = [])
      if (!list.some(seen => seen.rule === cause.rule && seen.property === cause.property)) {
        list.push(cause)
      }
    }

    const visit = (rules: CSSRuleList, stylesheet: string): void => {
      for (const rule of Array.from(rules)) {
        const nested = (rule as CSSGroupingRule).cssRules
        const styleRule = rule as CSSStyleRule
        if (nested && !styleRule.selectorText) {
          visit(nested, stylesheet)
          continue
        }
        if (!styleRule.selectorText || !styleRule.style) {
          continue
        }
        const physical = physicalOf(styleRule.style)
        if (physical.length === 0) {
          continue
        }
        for (const { path, element } of elements) {
          try {
            if (!element.matches(styleRule.selectorText)) {
              continue
            }
          } catch {
            continue
          }
          for (const { property, value } of physical) {
            record(path, {
              rule: styleRule.selectorText,
              property,
              value,
              stylesheet,
              suggestion: logical[property] ?? 'the inline-start or inline-end form'
            })
          }
        }
      }
    }

    for (const sheet of Array.from(document.styleSheets)) {
      const name = sheet.href ? sheet.href.split('/').pop()! : 'inline <style>'
      try {
        visit(sheet.cssRules, name)
      } catch {
        // A stylesheet from another origin does not expose its rules. The measurement already
        // found the defect; only the explanation is missing.
      }
    }

    // Inline style attributes, which no stylesheet scan would reach.
    for (const { path, element } of elements) {
      const inline = (element as HTMLElement).style
      if (!inline || inline.length === 0) {
        continue
      }
      for (const { property, value } of physicalOf(inline)) {
        record(path, {
          rule: path,
          property,
          value,
          stylesheet: 'style attribute',
          suggestion: logical[property] ?? 'the inline-start or inline-end form'
        })
      }
    }

    return causes
  }, { paths, logical: LOGICAL })
}

/**
 * Measures the page, flips the document's direction, measures again, and returns every element
 * that did not land on its mirror position. An empty array means the layout is direction
 * agnostic: nothing in it is pinned to a physical side.
 *
 * Findings are collapsed: when a container is off its mirror, its children are carried along and
 * are not reported again, so one defect produces one finding.
 */
export async function mirrorReport(page: Page, options: MirrorOptions = {}): Promise<MirrorFinding[]> {
  const tolerance = options.tolerance ?? 2
  const ignore = options.ignore ?? []
  const explain = options.explain ?? true
  const includeInline = options.includeInline ?? false

  const original = await page.locator('html').getAttribute('dir')
  const flipped: Direction = original === 'ltr' ? 'rtl' : 'ltr'

  const before = await measure(page, options.within, ignore, includeInline)
  let after: Measurement
  try {
    await page.locator('html').evaluate((html, dir) => html.setAttribute('dir', dir), flipped)
    await settle(page)
    after = await measure(page, options.within, ignore, includeInline)
  } finally {
    await page.locator('html').evaluate((html, dir) => {
      if (dir === null) {
        html.removeAttribute('dir')
      } else {
        html.setAttribute('dir', dir)
      }
    }, original)
    await settle(page)
  }

  const mirrored = new Map(after.elements.map(element => [element.path, element]))
  const candidates: MirrorFinding[] = []

  for (const element of before.elements) {
    const other = mirrored.get(element.path)
    if (!other) {
      continue
    }
    const expectedLeft = after.frame - other.right
    const offset = Math.abs(element.left - expectedLeft)
    const widthDelta = Math.abs(element.width - other.width)
    if (offset <= tolerance && widthDelta <= tolerance) {
      continue
    }
    candidates.push({
      selector: element.selector,
      path: element.path,
      text: element.text,
      offset: round(offset),
      widthDelta: round(widthDelta),
      before: { left: round(element.left), width: round(element.width) },
      after: { left: round(other.left), width: round(other.width) },
      expectedLeft: round(expectedLeft),
      causes: []
    })
  }

  const findings = collapse(candidates, tolerance)

  if (explain && findings.length > 0) {
    const causes = await explainFindings(page, findings.map(finding => finding.path))
    for (const finding of findings) {
      finding.causes = causes[finding.path] ?? []
    }
  }

  return findings
}

/**
 * Drops a finding whose ancestor is already reported with the same offset: that child did not
 * fail on its own, it was carried along by its container.
 */
function collapse(findings: MirrorFinding[], tolerance: number): MirrorFinding[] {
  const byDepth = [...findings].sort((a, b) => depth(a.path) - depth(b.path))
  const kept: MirrorFinding[] = []
  for (const finding of byDepth) {
    const carried = kept.some(
      parent => finding.path.startsWith(`${parent.path} > `) && Math.abs(finding.offset - parent.offset) <= tolerance * 2
    )
    if (!carried) {
      kept.push(finding)
    }
  }
  return kept.sort((a, b) => b.offset - a.offset)
}

function depth(path: string): number {
  return path.split(' > ').length
}

function round(value: number): number {
  return Math.round(value * 10) / 10
}

async function settle(page: Page): Promise<void> {
  await page.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  }))
}

/** One finding, written the way it should be read in a test report. */
export function describeFinding(finding: MirrorFinding): string {
  const lines = [
    `${finding.selector} is ${finding.offset}px from where its reflection would be`,
    `    as laid out: x=${finding.before.left} w=${finding.before.width}`,
    `    flipped:     x=${finding.after.left} w=${finding.after.width}, so the mirror would be x=${finding.expectedLeft}`
  ]
  if (finding.text) {
    lines.push(`    text:        "${finding.text}"`)
  }
  for (const cause of finding.causes) {
    lines.push(`    cause:       ${cause.rule} { ${cause.property}: ${cause.value} }  in ${cause.stylesheet}`)
    lines.push(`    use instead: ${cause.suggestion}`)
  }
  if (finding.causes.length === 0) {
    lines.push('    cause:       no physical property found in the page stylesheets, look for inline or injected styles')
  }
  return lines.join('\n')
}

/**
 * The whole report, grouped by the CSS rule behind it. One rule in a stylesheet can pin fifty
 * list items, and a developer needs to read it once, not fifty times.
 */
export function describeReport(findings: MirrorFinding[], listAtMost = 5): string {
  const groups = new Map<string, { cause?: CssCause, members: MirrorFinding[] }>()
  for (const finding of findings) {
    const cause = finding.causes[0]
    const key = cause ? `${cause.stylesheet}|${cause.rule}|${cause.property}` : `element:${finding.path}`
    const group = groups.get(key) ?? { cause, members: [] }
    group.members.push(finding)
    groups.set(key, group)
  }

  const blocks: string[] = []
  for (const { cause, members } of groups.values()) {
    if (!cause) {
      blocks.push(describeFinding(members[0]!))
      continue
    }
    const lines = [
      `${cause.rule} { ${cause.property}: ${cause.value} }  in ${cause.stylesheet}`,
      `    use instead: ${cause.suggestion}`,
      `    pins ${members.length} element${members.length === 1 ? '' : 's'}:`
    ]
    for (const member of members.slice(0, listAtMost)) {
      lines.push(`      ${member.selector}  ${member.offset}px off (x=${member.before.left}, mirror would be x=${member.expectedLeft})`)
    }
    if (members.length > listAtMost) {
      lines.push(`      and ${members.length - listAtMost} more`)
    }
    blocks.push(lines.join('\n'))
  }
  return blocks.join('\n\n')
}

/**
 * The page is its own mirror: no element is pinned to a physical side. This is the one assertion
 * that covers a whole page rather than an element, and the one to reach for on a screen nobody
 * has written right-to-left tests for yet.
 */
export async function expectMirrorsCleanly(page: Page, options: MirrorOptions = {}): Promise<void> {
  const findings = await mirrorReport(page, options)
  expect(
    findings.length,
    findings.length === 0
      ? ''
      : `\n\n${findings.length} element(s) did not mirror when the document direction was flipped:\n\n${describeReport(findings)}\n`
  ).toBe(0)
}
