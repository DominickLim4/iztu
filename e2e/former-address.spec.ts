import type { Page } from '@playwright/test'
import { FORMER_APP_FOLDERS, FORMER_PAGES_BASE } from '@/app/offline/former-addresses'
import { blankPath } from './app/static-server'
import { expect, test } from './app/fixtures'

// Until 2026-12-12 the app was published at /study-dom/app/ (and before v0.28.0 at /study-dom/);
// that address is gone, on the same origin. A browser that used it keeps the app's worker there,
// which goes on serving the old version from its caches. The app at its new address removes those
// workers and their caches when it opens, and keeps its own, the vault and every other worker.

const greeting = /^Bo(m dia|a tarde|a noite)\./
const OLD_APP = `${FORMER_PAGES_BASE}app/`
const OLD_APP_CACHE = `study-dom-app:${OLD_APP}:0123456789abcdef`
const OLD_ROOT_CACHE = 'study-dom-app-0123456789abcdef'
/** Another worker and cache of the same origin, not the app's. */
const OTHER = '/outro/'
const OTHER_CACHE = 'outro-cache'

/** A worker that takes over at once and keeps nothing: enough to be registered and active. */
const WORKER = `
self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()))
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
`

async function scopes(page: Page): Promise<string[]> {
  return page.evaluate(async () =>
    (await navigator.serviceWorker.getRegistrations())
      .map((registration) => registration.scope)
      .sort(),
  )
}

async function cacheNames(page: Page): Promise<string[]> {
  return page.evaluate(async () => (await caches.keys()).sort())
}

/** Registers a worker for `folder` from the page and waits until it is active. */
async function registerWorker(page: Page, folder: string): Promise<void> {
  await page.evaluate(async (scope) => {
    const registration = await navigator.serviceWorker.register(`${scope}sw.js`, { scope })
    const worker = registration.installing ?? registration.waiting ?? registration.active
    if (worker === null) throw new Error('no worker')
    if (worker.state === 'activated') return
    await new Promise<void>((resolve, reject) => {
      worker.addEventListener('statechange', () => {
        if (worker.state === 'activated') resolve()
        if (worker.state === 'redundant') reject(new Error('the worker did not install'))
      })
    })
  }, folder)
}

test('the app at its new address retires the workers and caches of its former one, and keeps its own and the vault', async ({
  app,
}) => {
  test.setTimeout(90_000)
  const { page, server } = app
  const appScope = server.url

  // The app at its address now, with a vault and its own worker, as after any visit.
  await app.open()
  await page.getByRole('button', { name: 'Começar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
  await expect.poll(() => scopes(page), { timeout: 30_000 }).toEqual([appScope])
  await expect.poll(() => cacheNames(page), { timeout: 30_000 }).toHaveLength(1)
  const [ownCache] = await cacheNames(page)
  expect(ownCache).toMatch(/^study-dom-app:\/iztu\/app\/:[0-9a-f]+$/u)

  // What a browser that used the former address still has, and another worker of the origin.
  await page.goto(`${server.origin}${blankPath}`)
  for (const folder of [...FORMER_APP_FOLDERS, OTHER]) {
    server.serveScript(`${folder}sw.js`, WORKER)
    await registerWorker(page, folder)
  }
  await page.evaluate(
    async (names) => {
      for (const name of names) await caches.open(name)
    },
    [OLD_APP_CACHE, OLD_ROOT_CACHE, OTHER_CACHE],
  )
  // The former address is gone: its worker's update check finds nothing.
  for (const folder of FORMER_APP_FOLDERS) server.serveScript(`${folder}sw.js`, null)
  const origin = server.origin
  expect(await scopes(page)).toEqual(
    [appScope, `${origin}${FORMER_PAGES_BASE}`, `${origin}${OLD_APP}`, `${origin}${OTHER}`].sort(),
  )

  await app.open()
  await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
  await expect
    .poll(() => scopes(page), { timeout: 30_000 })
    .toEqual([appScope, `${origin}${OTHER}`].sort())
  await expect
    .poll(() => cacheNames(page), { timeout: 30_000 })
    .toEqual([ownCache, OTHER_CACHE].sort())
  // The app's own worker still controls the page.
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL ?? null))
    .toBe(`${appScope}sw.js`)
})
