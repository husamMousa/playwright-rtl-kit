// A static file server for the demo pages: no dependencies, so `playwright test` needs nothing
// installed beyond Playwright itself. Playwright starts it through `webServer` in
// playwright.config.ts, and `npm run serve` starts it by hand.

import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
const port = Number(process.env.PORT ?? 4173)

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml'
}

createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname)
  const relative = normalize(path === '/' ? 'correct.html' : path).replace(/^([/\\]|\.\.)+/, '')
  try {
    const body = await readFile(join(root, relative))
    response.writeHead(200, {
      'content-type': types[extname(relative)] ?? 'application/octet-stream',
      'cache-control': 'no-store'
    })
    response.end(body)
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    response.end(`not found: ${relative}\n`)
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`demo pages on http://127.0.0.1:${port}/`)
})
