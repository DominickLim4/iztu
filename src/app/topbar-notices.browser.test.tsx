import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import {
  contribute,
  defineModule,
  shellSlot,
  useModuleHost,
  type Announce,
  type AnyModule,
} from '@/kernel'
import { createMemoryPlatform } from '@/platform/memory/memory'
import type { Platform } from '@/platform/types'
import type { Session } from '@/session'
import { createIndex, createMemoryIndexCache, createVault } from '@/vault'
import { App } from './App'
import { bootstrap } from './bootstrap'
import { GUIDES_KEY } from './guides/guides'
import { APP_MODULES, startModules } from './modules'
import { inactiveOffline, type OfflineController, type OfflineSnapshot } from './offline/controller'

// The notices of the shell (the status line, with or without an action, and the notice of a new
// version) never deform the top bar: with one on screen, no control of the top bar (or of the menu
// bar's row under it) moves, changes size or is drawn over, with the menu bar and with the
// sidebar, at 100% and at 150% text with the WCAG spacing, wide and narrow. They show below the
// top bar, where they can be read.

let root: Root | undefined
let session: Session | undefined
let announce: Announce | null = null
const undo: (() => void)[] = []

/** A module whose only piece hands the test the shell's `announce`. */
const speaker: AnyModule = defineModule({
  id: 'aviso',
  label: 'Aviso',
  slots: [
    contribute(shellSlot, 'aviso', {
      place: 'overlay',
      order: 90,
      Piece: function Speaker() {
        announce = useModuleHost().announce
        return null
      },
    }),
  ],
})

let snapshot: OfflineSnapshot = inactiveOffline.getSnapshot()
const listeners = new Set<() => void>()
/** The web app's service worker, as far as its notice of a new version goes. */
const offline: OfflineController = {
  ...inactiveOffline,
  subscribe: (listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  getSnapshot: () => snapshot,
}

function setUpdate(update: OfflineSnapshot['update']): void {
  snapshot = { ...snapshot, update }
  for (const listener of listeners) listener()
}

beforeEach(() => {
  location.hash = '#/'
  document.documentElement.dataset['motion'] = 'reduce'
  snapshot = inactiveOffline.getSnapshot()
  undo.push(startModules([...APP_MODULES, speaker]))
})

afterEach(() => {
  root?.unmount()
  root = undefined
  session?.dispose()
  session = undefined
  announce = null
  for (const step of undo.splice(0).reverse()) step()
  document.body.replaceChildren()
  delete document.documentElement.dataset['motion']
})

async function load(device: Record<string, unknown>): Promise<void> {
  const platform: Platform = createMemoryPlatform()
  await platform.local.set(GUIDES_KEY, 'off')
  for (const [key, value] of Object.entries(device)) await platform.local.set(key, value)
  const fs = await platform.restoreVault()
  if (fs === null) throw new Error('no vault storage')
  await createVault(fs)
  const props = await bootstrap(platform, {
    createIndex: (vault) => createIndex(vault.fs, vault.info.vaultId, createMemoryIndexCache()),
  })
  session = props.session
  const container = document.createElement('div')
  container.id = 'root'
  document.body.append(container)
  root = createRoot(container)
  root.render(<App {...props} offline={offline} />)
  await expect.element(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect.poll(() => announce).not.toBeNull()
}

/** Every control of the top bar and of the menu bar's row: where it is, its size, what is on top. */
function controls(): string[] {
  const all = document.querySelectorAll<HTMLElement>(
    '.app-topbar :is(button, a), .app-menubar-row :is(button, a, [role="menuitem"])',
  )
  return [...all]
    .filter((element) => element.closest('.app-notices, .app-announcement, .app-update') === null)
    .filter((element) => element.getClientRects().length > 0)
    .map((element) => {
      const rect = element.getBoundingClientRect()
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
      const name = (element.getAttribute('aria-label') ?? element.textContent).trim()
      const box = [rect.x, rect.y, rect.width, rect.height].map((value) => value.toFixed(1))
      const on = hit !== null && (hit === element || element.contains(hit)) ? 'free' : 'covered'
      return `${name.slice(0, 40)} ${box.join(' ')} ${on}`
    })
}

/** Lets the layout settle after a change. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 150))

/** The lowest edge of the top bar and of the menu bar's row under it. */
function topEdge(): number {
  const parts = document.querySelectorAll('.app-topbar, .app-menubar-row')
  return Math.max(...[...parts].map((part) => part.getBoundingClientRect().bottom))
}

describe('a notice of the shell', () => {
  for (const nav of ['menubar', 'sidebar'] as const) {
    for (const scale of [100, 150] as const) {
      for (const width of [1280, 800]) {
        it(`leaves the top bar as it was (${nav}, ${String(scale)}%, ${String(width)} px)`, async () => {
          await page.viewport(width, 900)
          await load({
            'nav-mode': nav,
            reading: { textScale: scale, spacing: scale === 150 ? 'max' : 'normal' },
          })
          await settle()
          const before = controls()
          expect(before.length).toBeGreaterThan(2)

          announce?.('Tudo salvo.', 'positive')
          await settle()
          expect(controls(), 'a short line').toEqual(before)

          announce?.(
            'A nota “Uma nota com um nome bem comprido para ver onde ele acaba” foi para a lixeira.',
            'positive',
            { action: { label: 'Desfazer', run: () => undefined } },
          )
          await settle()
          expect(controls(), 'a long line with an action').toEqual(before)

          setUpdate({ status: 'blocked', how: 'reload', where: 'elsewhere' })
          await settle()
          expect(controls(), 'and a new version').toEqual(before)

          // Both are there, readable and usable, under the top bar.
          const line = page.getByText(/foi para a lixeira\.$/)
          const update = page.getByText(
            'Outra aba do app tem texto não salvo; a atualização esperou.',
          )
          await expect.element(line).toBeVisible()
          await expect.element(update).toBeVisible()
          await expect.element(page.getByRole('button', { name: 'Desfazer' })).toBeVisible()
          await expect.element(page.getByRole('button', { name: 'Atualizar' })).toBeVisible()
          for (const shown of [line, update]) {
            const rect = shown.element().getBoundingClientRect()
            expect(rect.top).toBeGreaterThanOrEqual(topEdge())
            expect(rect.bottom).toBeLessThanOrEqual(innerHeight)
            expect(rect.left).toBeGreaterThanOrEqual(0)
            expect(rect.right).toBeLessThanOrEqual(innerWidth)
          }
        })
      }
    }
  }
})
