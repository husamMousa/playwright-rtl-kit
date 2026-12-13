/** The two writing directions a line of text can run in. */
export type Direction = 'rtl' | 'ltr'

/** How long an assertion that retries is allowed to keep retrying. */
export interface PollOptions {
  /** Milliseconds. Defaults to Playwright's `expect` timeout. */
  timeout?: number
}
