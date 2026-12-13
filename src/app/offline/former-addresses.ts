import { buildOfCache } from '@/service-worker/caches'
import { WORKER_SCRIPT } from '@/service-worker/protocol'

// The addresses the app had before it was called Iztu. Until 2026-12-12 the project was published
// at /study-dom/ (the site, and until v0.26.0 the app itself) and the app at /study-dom/app/; that
// folder is gone and answers 404, with no redirect. The origin stayed the same, so the vault and
// the device's storage are the same, but a browser that used the app there keeps its service
// worker: the update check fails, the registration is never dropped, and the worker goes on
// serving the old version from its caches (on a phone, the app installed from the old address
// opens it for good). The app at its new address removes those registrations and their caches,
// and only those: never its own, never the vault (origin private file system), the device's
// database or any other storage. A browser that refuses or has none of it loses nothing.

/** Where the project was published before (build/pages.ts has where it is now). */
export const FORMER_PAGES_BASE = '/study-dom/'

/** The folders the app's service worker was registered for: the site's root, then app/. */
export const FORMER_APP_FOLDERS = [FORMER_PAGES_BASE, `${FORMER_PAGES_BASE}app/`] as const

/** Names of the caches of the app's worker at the site's root up to v0.26.0; no folder in them. */
const ROOT_APP_CACHE = /^study-dom-app-[0-9a-f]{8,64}$/u

export interface RegistrationFacts {
  scope: string
  /** The script URLs of the registration's workers (active, waiting, installing). */
  scripts: readonly string[]
}

export interface RetirementPlan {
  /** Scopes of the registrations to remove. */
  unregister: string[]
  deleteCaches: string[]
}

function parse(url: string): URL | null {
  try {
    return new URL(url)
  } catch {
    return null
  }
}

/**
 * The registration is the app's worker at one of the former folders: the folder exactly (not one
 * inside or beside it), on this origin, and every worker of it loaded from the app's script there.
 * The script is the evidence that the registration is the app's, read before anything is removed.
 */
function isFormerWorker(registration: RegistrationFacts, origin: string): boolean {
  const scope = parse(registration.scope)
  if (scope?.origin !== origin) return false
  const folder = FORMER_APP_FOLDERS.find((candidate) => candidate === scope.pathname)
  if (folder === undefined || registration.scripts.length === 0) return false
  return registration.scripts.every((script) => {
    const url = parse(script)
    return url?.origin === origin && url.pathname === `${folder}${WORKER_SCRIPT}`
  })
}

/**
 * What the app serving `scope` removes: the app's workers at the former folders, the caches named
 * after those folders (src/service-worker/caches.ts), and the root app's caches, which carry no
 * folder in their name and so go only together with that worker. Nothing when the app itself runs
 * under the former address.
 */
export function retirementPlan(state: {
  scope: string
  registrations: readonly RegistrationFacts[]
  caches: readonly string[]
}): RetirementPlan {
  const current = parse(state.scope)
  if (current === null || current.pathname.startsWith(FORMER_PAGES_BASE)) {
    return { unregister: [], deleteCaches: [] }
  }
  const retired = state.registrations.filter((registration) =>
    isFormerWorker(registration, current.origin),
  )
  const rootWorker = retired.some(
    (registration) => parse(registration.scope)?.pathname === FORMER_PAGES_BASE,
  )
  const formerScopes = FORMER_APP_FOLDERS.map((folder) => new URL(folder, current.origin).href)
  const deleteCaches = state.caches.filter(
    (name) =>
      formerScopes.some((scope) => buildOfCache(name, scope) !== null) ||
      (rootWorker && ROOT_APP_CACHE.test(name)),
  )
  return { unregister: retired.map((registration) => registration.scope), deleteCaches }
}

interface Registration {
  scope: string
  active: { scriptURL: string } | null
  waiting: { scriptURL: string } | null
  installing: { scriptURL: string } | null
  unregister: () => Promise<boolean>
}

interface Registrations {
  getRegistrations: () => Promise<readonly Registration[]>
}

interface CacheList {
  keys: () => Promise<readonly string[]>
  delete: (name: string) => Promise<boolean>
}

/**
 * Removes the workers and caches of the former addresses (see retirementPlan). Never throws: each
 * step that the browser refuses is skipped, and the others still run.
 */
export async function retireFormerAddresses(
  container: Registrations | undefined,
  cacheStorage: CacheList | undefined,
  scope: string,
): Promise<void> {
  const registrations = (await container?.getRegistrations().catch(() => null)) ?? []
  const caches = (await cacheStorage?.keys().catch(() => null)) ?? []
  const plan = retirementPlan({
    scope,
    registrations: registrations.map((registration) => ({
      scope: registration.scope,
      scripts: [registration.active, registration.waiting, registration.installing]
        .filter((worker) => worker !== null)
        .map((worker) => worker.scriptURL),
    })),
    caches,
  })
  const leaving = new Set(plan.unregister)
  await Promise.all(
    registrations
      .filter((registration) => leaving.has(registration.scope))
      .map((registration) => registration.unregister().catch(() => false)),
  )
  for (const name of plan.deleteCaches) await cacheStorage?.delete(name).catch(() => false)
}
