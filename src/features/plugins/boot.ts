import type { LocalStore } from '@/platform/types'
import { DEVICE_OFF_KEY, consentKey } from './ids'

// What decides, in the first load and without the host, whether plugins start on this page (plan
// decision 6): none before the app is open and idle, none when the address asked for none
// ('#/?sem-plugins', also '?sem-plugins'), none while they are off on this device, and only when
// the vault has one the person turned on here. The address is read when the app's code is first
// evaluated, before the panes put their own address in its place.

const ASKS_NONE = /(?:^|[?&])sem-plugins(?:[=&]|$)/u

function asksNone(href: string): boolean {
  const hash = href.indexOf('#')
  const page = hash === -1 ? href : href.slice(0, hash)
  const fragment = hash === -1 ? '' : href.slice(hash + 1)
  const pageQuery = page.includes('?') ? page.slice(page.indexOf('?') + 1) : ''
  const fragmentQuery = fragment.includes('?') ? fragment.slice(fragment.indexOf('?') + 1) : ''
  return ASKS_NONE.test(pageQuery) || ASKS_NONE.test(fragmentQuery)
}

let offThisPage = typeof location !== 'undefined' && asksNone(location.href)
const listeners = new Set<() => void>()

if (typeof window !== 'undefined') {
  // Typed into an open page, it stops the ones running, for the rest of the page's life.
  window.addEventListener('hashchange', () => {
    if (offThisPage || !asksNone(location.href)) return
    offThisPage = true
    for (const listener of [...listeners]) listener()
  })
}

/** Whether this page was asked to run no plugin. */
export function pluginsOffThisPage(): boolean {
  return offThisPage
}

/** Calls back once the page is asked to run no plugin; returns a function that stops it. */
export function onPluginsOffThisPage(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Whether any plugin of the vault is on for this device, read without the host. */
export async function anyPluginOn(local: LocalStore, vaultId: string): Promise<boolean> {
  if (offThisPage) return false
  const [off, consents] = await Promise.all([
    local.get<unknown>(DEVICE_OFF_KEY),
    local.get<unknown>(consentKey(vaultId)),
  ])
  if (off === true) return false
  return typeof consents === 'object' && consents !== null && Object.keys(consents).length > 0
}

/**
 * Calls `run` once the page is idle after the app opened: when the browser says it is idle, or
 * after `ms` at the latest. Returns a function that cancels it.
 */
export function whenIdle(run: () => void, ms = 2000): () => void {
  const idle = globalThis as {
    requestIdleCallback?: (callback: () => void, options: { timeout: number }) => number
    cancelIdleCallback?: (id: number) => void
  }
  if (idle.requestIdleCallback !== undefined && idle.cancelIdleCallback !== undefined) {
    const id = idle.requestIdleCallback(run, { timeout: ms })
    const cancel = idle.cancelIdleCallback
    return () => {
      cancel(id)
    }
  }
  const timer = setTimeout(run, ms / 2)
  return () => {
    clearTimeout(timer)
  }
}

/** The names of the plugins this page knows, for a pane's title before the panel's code loads. */
export const pluginNames = new Map<string, string>()
