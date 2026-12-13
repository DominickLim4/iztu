import { describe, expect, it } from 'vitest'
import {
  FORMER_APP_FOLDERS,
  retireFormerAddresses,
  retirementPlan,
  type RegistrationFacts,
} from './former-addresses'

const ORIGIN = 'https://user.github.io'
const SCOPE = `${ORIGIN}/iztu/app/`
const OLD_APP = `${ORIGIN}/study-dom/app/`
const OLD_ROOT = `${ORIGIN}/study-dom/`

/** A registration whose worker was loaded from `<scope>sw.js`, as every worker of the app was. */
function own(scope: string): RegistrationFacts {
  return { scope, scripts: [`${scope}sw.js`] }
}

describe('the former addresses', () => {
  it('are the old site root and the old app folder', () => {
    expect(FORMER_APP_FOLDERS).toEqual(['/study-dom/', '/study-dom/app/'])
  })
})

describe('what the app at its new address retires', () => {
  it("removes the app's workers of the old app folder and of the old site root", () => {
    const plan = retirementPlan({
      scope: SCOPE,
      registrations: [own(SCOPE), own(OLD_APP), own(OLD_ROOT)],
      caches: [],
    })
    expect(plan.unregister).toEqual([OLD_APP, OLD_ROOT])
  })

  it("never removes the current address's worker or its caches", () => {
    const current = `study-dom-app:/iztu/app/:0123456789abcdef`
    const plan = retirementPlan({ scope: SCOPE, registrations: [own(SCOPE)], caches: [current] })
    expect(plan).toEqual({ unregister: [], deleteCaches: [] })
  })

  it('leaves the workers of any other folder of the origin, even next to or inside the old ones', () => {
    const others = [
      `${ORIGIN}/`,
      `${ORIGIN}/iztu/`,
      `${ORIGIN}/study-dom-notes/`,
      `${ORIGIN}/study-dom/app/inner/`,
      `${ORIGIN}/study-dom/site/`,
      `${ORIGIN}/outro/app/`,
    ].map(own)
    const plan = retirementPlan({ scope: SCOPE, registrations: others, caches: [] })
    expect(plan.unregister).toEqual([])
  })

  it('leaves a worker at an old folder that was not loaded from the app’s script there', () => {
    const plan = retirementPlan({
      scope: SCOPE,
      registrations: [
        { scope: OLD_APP, scripts: [`${OLD_APP}outro.js`] },
        { scope: OLD_ROOT, scripts: [`${ORIGIN}/elsewhere/sw.js`] },
        { scope: OLD_APP, scripts: [] },
        { scope: OLD_ROOT, scripts: ['https://other.example/study-dom/sw.js'] },
      ],
      caches: [],
    })
    expect(plan.unregister).toEqual([])
  })

  it('takes a worker whose script was loaded from the app’s script with a query', () => {
    const plan = retirementPlan({
      scope: SCOPE,
      registrations: [{ scope: OLD_APP, scripts: [`${OLD_APP}sw.js?v=1`] }],
      caches: [],
    })
    expect(plan.unregister).toEqual([OLD_APP])
  })

  it('leaves workers of another origin, whatever their folder', () => {
    const plan = retirementPlan({
      scope: SCOPE,
      registrations: [own('https://other.example/study-dom/app/')],
      caches: [],
    })
    expect(plan.unregister).toEqual([])
  })

  it("deletes the old app folder's caches, named after that folder, and nothing else", () => {
    const plan = retirementPlan({
      scope: SCOPE,
      registrations: [],
      caches: [
        'study-dom-app:/study-dom/app/:0123456789abcdef',
        'study-dom-app:/study-dom/app/:fedcba9876543210',
        'study-dom-app:/iztu/app/:0123456789abcdef',
        'study-dom-app:/study-dom/app/inner/:0123456789abcdef',
        'study-dom-app:/study-dom/app/:not-a-build',
        'study-dom-app:/outro/:0123456789abcdef',
        'workbox-precache-v2',
        'outro-cache',
        '',
      ],
    })
    expect(plan.deleteCaches).toEqual([
      'study-dom-app:/study-dom/app/:0123456789abcdef',
      'study-dom-app:/study-dom/app/:fedcba9876543210',
    ])
  })

  it("deletes the root app's caches (unnamed folder) only with its worker found at the old root", () => {
    const legacy = 'study-dom-app-0123456789abcdef'
    const caches = [legacy, 'study-dom-app-xyz', 'study-dom-app-']
    expect(retirementPlan({ scope: SCOPE, registrations: [], caches }).deleteCaches).toEqual([])
    expect(
      retirementPlan({ scope: SCOPE, registrations: [own(OLD_APP)], caches }).deleteCaches,
    ).toEqual([])
    expect(
      retirementPlan({ scope: SCOPE, registrations: [own(OLD_ROOT)], caches }).deleteCaches,
    ).toEqual([legacy])
  })

  it('does nothing when the app itself runs at a former address', () => {
    for (const scope of [OLD_APP, OLD_ROOT, `${ORIGIN}/study-dom/outra/`]) {
      const plan = retirementPlan({
        scope,
        registrations: [own(OLD_APP), own(OLD_ROOT)],
        caches: ['study-dom-app:/study-dom/app/:0123456789abcdef', 'study-dom-app-0123456789'],
      })
      expect(plan).toEqual({ unregister: [], deleteCaches: [] })
    }
  })
})

interface FakeRegistration {
  scope: string
  active: { scriptURL: string } | null
  waiting: { scriptURL: string } | null
  installing: { scriptURL: string } | null
  unregister: () => Promise<boolean>
}

function fakeBrowser(scopes: string[], names: string[]) {
  const removed: string[] = []
  const deleted: string[] = []
  const registrations: FakeRegistration[] = scopes.map((scope) => ({
    scope,
    active: { scriptURL: `${scope}sw.js` },
    waiting: null,
    installing: null,
    unregister: () => {
      removed.push(scope)
      return Promise.resolve(true)
    },
  }))
  const container = { getRegistrations: () => Promise.resolve(registrations) }
  const cacheStorage = {
    keys: () => Promise.resolve(names),
    delete: (name: string) => {
      deleted.push(name)
      return Promise.resolve(true)
    },
  }
  return { container, cacheStorage, removed, deleted }
}

describe('retiring the former addresses in the browser', () => {
  it('unregisters the old workers and deletes their caches', async () => {
    const browser = fakeBrowser(
      [SCOPE, OLD_APP, OLD_ROOT],
      [
        'study-dom-app:/iztu/app/:0123456789abcdef',
        'study-dom-app:/study-dom/app/:0123456789abcdef',
        'study-dom-app-0123456789abcdef',
        'outro-cache',
      ],
    )
    await retireFormerAddresses(browser.container, browser.cacheStorage, SCOPE)
    expect(browser.removed).toEqual([OLD_APP, OLD_ROOT])
    expect(browser.deleted).toEqual([
      'study-dom-app:/study-dom/app/:0123456789abcdef',
      'study-dom-app-0123456789abcdef',
    ])
  })

  it('reads a worker still installing or waiting as the registration’s script', async () => {
    const browser = fakeBrowser([OLD_APP], [])
    const [registration] = await browser.container.getRegistrations()
    if (registration === undefined) throw new Error('no registration')
    registration.installing = registration.active
    registration.active = null
    await retireFormerAddresses(browser.container, browser.cacheStorage, SCOPE)
    expect(browser.removed).toEqual([OLD_APP])
  })

  it('never fails: no registrations to read, no caches, a refusal on the way', async () => {
    const refusing = {
      getRegistrations: () => Promise.reject(new DOMException('no', 'SecurityError')),
    }
    await expect(retireFormerAddresses(refusing, undefined, SCOPE)).resolves.toBeUndefined()
    await expect(retireFormerAddresses(undefined, undefined, SCOPE)).resolves.toBeUndefined()

    const browser = fakeBrowser([OLD_APP, OLD_ROOT], ['study-dom-app:/study-dom/app/:0123456789'])
    const [first] = await browser.container.getRegistrations()
    if (first === undefined) throw new Error('no registration')
    first.unregister = () => Promise.reject(new Error('gone'))
    browser.cacheStorage.keys = () => Promise.reject(new Error('refused'))
    await expect(
      retireFormerAddresses(browser.container, browser.cacheStorage, SCOPE),
    ).resolves.toBeUndefined()
    // One refusal does not stop the others.
    expect(browser.removed).toEqual([OLD_ROOT])
  })
})
