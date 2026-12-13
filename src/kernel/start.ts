import type { DesktopShell, LocalStore } from '@/platform/types'
import type { AnyModule } from './module'
import { placeHref, type Place } from './places'

// What a module makes before the app's first render, for its provider alone (`provider.start`):
// state the first frame must already show (a choice kept on the device) and what the page's address
// brought for it (a login's return). The app runs the three steps at the entry and in its
// bootstrap, then hands each provider what its own start made, as its `start` prop: no other part
// of the app, and no other module, can reach it.

/** The address bar, as the page's entry reads and cleans it. */
export interface PageAddress {
  href(): string
  /** Puts `url` in place of the address, without a new history entry. */
  replace(url: string): void
}

/**
 * The part of the page's address that is a module's: the names of the query's and the fragment's
 * parameters it owns. No two installed modules name the same parameter (the registry refuses it),
 * and a module is shown its own parameters alone, so a login's code or token never reaches another
 * module, whatever the order of the list.
 */
export interface AddressCapture<C> {
  /** Names in the query (`?code=…`). */
  query: readonly string[]
  /** Names in a fragment that is not a route (`#access_token=…`; a route starts with `/`). */
  fragment: readonly string[]
  /**
   * Run when the page's entry is evaluated, before the router or anything else reads the address,
   * and only when the address carries at least one of the module's names: given the address with
   * only those parameters (its origin and path, then its own query and fragment), says what they
   * are. By then every module's parameters are already out of the address bar, whether or not a
   * module takes them. An address a module takes loses its whole query and fragment, without a
   * new history entry, and shows `show`. Run again on each later change of the fragment: the
   * address is cleaned the same way, and what it takes then is dropped. Pure: it never touches
   * the address.
   */
  take(href: string): AddressTake<C> | null
}

/** What a module's capture took out of the page's address. */
export interface AddressTake<C> {
  /** Kept for the module's `make`. */
  value: C
  /** Where the page goes once the address is clean. */
  show: Place
}

/** What the app lends a module's start: the device and the page, never the vault. */
export interface StartSource {
  /** What this device keeps outside the vault. A module uses keys of its own ('<id>-…'). */
  local: LocalStore
  /**
   * What a module may ask of the installed app's window: to open a page in the person's browser,
   * and whether YouTube's player plays in it. Null in a browser.
   */
  desktop: Pick<DesktopShell, 'openInBrowser' | 'youtubePlays'> | null
  /** Saves the open edits, as before the page is left; true when everything was saved. */
  flush(): Promise<boolean>
}

/**
 * A module's start. `S` is what its provider gets; `R` what it reads from the device; `C` what it
 * takes out of the address.
 */
export interface ModuleStart<S, R = unknown, C = unknown> {
  /** What the module takes out of the page's address (a login's return); see AddressCapture. */
  capture?: AddressCapture<C>
  /** Read from the device together with the app's own preferences, before the first render. */
  read(local: LocalStore): Promise<R>
  /** What stands for `read` when it fails, or when the app read nothing. */
  unread: R
  /** Once per page, at once: what the module's provider gets as `start`. */
  make(read: R, source: StartSource, captured: C | null): S
}

/**
 * What each module's capture took at the page's entry, by module, until its start is made: making
 * it hands the value over and takes it out of here, so a login's code or token is kept by the
 * module's start alone.
 */
export type ModuleCaptures = Map<AnyModule, unknown>

/** What each module's start read from the device, by module; a read that failed is absent. */
export type ModuleReads = ReadonlyMap<AnyModule, unknown>

function startOf(definition: AnyModule): ModuleStart<unknown> | undefined {
  return definition.provider?.start
}

/**
 * The address as `capture` may see it: its origin and path, then only the parameters it names.
 * Null when the address carries none of them.
 */
function ownPart(href: string, capture: AddressCapture<unknown>): string | null {
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return null
  }
  const keep = (params: URLSearchParams, names: readonly string[]) =>
    new URLSearchParams([...params].filter(([name]) => names.includes(name)))
  const query = keep(url.searchParams, capture.query)
  const raw = url.hash.replace(/^#/u, '')
  const fragment = keep(new URLSearchParams(isRoute(raw) ? '' : raw), capture.fragment)
  if (query.size === 0 && fragment.size === 0) return null
  const ownQuery = query.size === 0 ? '' : `?${query.toString()}`
  const ownFragment = fragment.size === 0 ? '' : `#${fragment.toString()}`
  return `${url.origin}${url.pathname}${ownQuery}${ownFragment}`
}

/** Whether a fragment is a route of the app's (`#/notes`) rather than parameters. */
function isRoute(fragment: string): boolean {
  return fragment === '' || fragment.startsWith('/')
}

/**
 * The address with every parameter a module owns taken out of the query and of a fragment that is
 * not a route; the rest as it came.
 */
function withoutOwned(href: string, captures: readonly AddressCapture<unknown>[]): string {
  const url = new URL(href)
  const owned = (part: 'query' | 'fragment', name: string) =>
    captures.some((capture) => capture[part].includes(name))
  const query = new URLSearchParams([...url.searchParams].filter(([name]) => !owned('query', name)))
  const raw = url.hash.replace(/^#/u, '')
  const fragment = isRoute(raw)
    ? raw
    : new URLSearchParams(
        [...new URLSearchParams(raw)].filter(([name]) => !owned('fragment', name)),
      ).toString()
  const rest = query.size === 0 ? '' : `?${query.toString()}`
  return `${url.origin}${url.pathname}${rest}${fragment === '' ? '' : `#${fragment}`}`
}

/**
 * Lets each module take its part out of the page's address. When the address carries any module's
 * parameters, all of them leave the address bar first (without a new history entry), before any
 * module is asked, so no module, nor anything after, ever reads another's (a login's code) there,
 * whatever the order of the list. Then each module is shown its own parameters, as they came; if
 * any takes them, the address loses its query and fragment and shows the place the first module
 * in list order asked for. Navigation must be installed (that place becomes the address).
 */
export function captureAddress(
  modules: readonly AnyModule[],
  address: PageAddress,
): ModuleCaptures {
  const href = address.href()
  const captures: ModuleCaptures = new Map()
  const asked: { definition: AnyModule; capture: AddressCapture<unknown>; own: string }[] = []
  for (const definition of modules) {
    const capture = startOf(definition)?.capture
    if (capture === undefined) continue
    const own = ownPart(href, capture)
    if (own !== null) asked.push({ definition, capture, own })
  }
  if (asked.length === 0) return captures
  address.replace(
    withoutOwned(
      href,
      asked.map(({ capture }) => capture),
    ),
  )
  let show: Place | null = null
  for (const { definition, capture, own } of asked) {
    const taken = capture.take(own)
    if (taken === null) continue
    captures.set(definition, taken.value)
    show ??= taken.show
  }
  if (show !== null) {
    const url = new URL(href)
    address.replace(`${url.origin}${url.pathname}${placeHref(show)}`)
  }
  return captures
}

/** Reads each module's start from the device, together; a read that fails is left out. */
export async function readModuleStarts(
  modules: readonly AnyModule[],
  local: LocalStore,
): Promise<ModuleReads> {
  const reads = await Promise.all(
    modules.map(async (definition) => {
      const start = startOf(definition)
      if (start === undefined) return null
      try {
        return [definition, await start.read(local)] as const
      } catch {
        return null
      }
    }),
  )
  return new Map(reads.filter((read) => read !== null))
}

/** What the modules' starts made, for the app to hand each provider its own. */
export interface ModuleStarts {
  /** What the module's start made, made once per page; undefined for a module without a start. */
  of(definition: AnyModule): unknown
}

/**
 * Makes the starts of `modules` at once, in list order, from what was read (`unread` where
 * nothing was) and captured. The start of any other module (one installed later) is made from its
 * `unread`, with nothing captured, when first asked.
 */
export function makeModuleStarts(
  modules: readonly AnyModule[],
  source: StartSource,
  given: { reads?: ModuleReads; captures?: ModuleCaptures } = {},
): ModuleStarts {
  const made = new Map<AnyModule, unknown>()
  const make = (definition: AnyModule): unknown => {
    if (made.has(definition)) return made.get(definition)
    const start = startOf(definition)
    if (start === undefined) return undefined
    const read = given.reads?.has(definition) === true ? given.reads.get(definition) : start.unread
    const captured = given.captures?.get(definition) ?? null
    // Handed to the start alone: nothing else keeps it.
    given.captures?.delete(definition)
    const value = start.make(read, source, captured)
    made.set(definition, value)
    return value
  }
  for (const definition of modules) make(definition)
  return { of: make }
}
