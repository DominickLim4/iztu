import type { Locator, Page } from '@playwright/test'
import { expect, test, writeVaultFile } from './app/fixtures'

// Closing right after typing never loses text (M1.4). A note saves 600 ms after the last key;
// every way of closing it saves what is pending first. To prove that it is the closing that
// saves, and not the 600 ms timer, the page's clock stands still from before the typing until the
// file is checked: the timer never fires, and only the closing can have written the text.
// (Reloading and closing the browser tab, where the page itself goes, are in notes.spec.ts, G5.)

const greeting = /^Bo(m dia|a tarde|a noite)\./
const typed = ' e o fim digitado antes de fechar.'

const STORAGE_FOLDER = 'study-dom'

async function press(page: Page, shortcut: string): Promise<void> {
  const announced = await page.locator('.app-search').getAttribute('aria-keyshortcuts')
  const mod = announced?.startsWith('Meta') === true ? 'Meta' : 'Control'
  await page.keyboard.press(shortcut.replace('Mod', mod))
}

function noteHash(path: string): string {
  return `#/notes/${path.split('/').map(encodeURIComponent).join('/')}`
}

async function go(page: Page, hash: string): Promise<void> {
  await page.evaluate((target) => {
    location.hash = target
  }, hash)
}

function editorIn(scope: Page | Locator): Locator {
  return scope.getByRole('textbox', { name: /^Texto da nota/ })
}

/** Creates a vault with these notes (written behind the app's back) and reloads. */
async function vaultWith(page: Page, notes: Record<string, string>): Promise<void> {
  await page.getByRole('button', { name: 'Começar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
  for (const [path, text] of Object.entries(notes)) await writeVaultFile(page, path, text)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}

async function openNote(page: Page, path: string): Promise<void> {
  await go(page, noteHash(path))
  const title = path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/, '')
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
  await expect(editorIn(page)).toBeVisible()
}

/**
 * The text of one vault file, read once under the storage adapter's shared locks (as vaultFiles
 * in the fixtures reads), without any timer of the page: its clock stands still here. Undefined
 * while the file cannot be read whole (a write in progress); the caller asks again.
 */
async function fileNow(page: Page, path: string): Promise<string | undefined> {
  return page.evaluate(
    async ({ folder, path: wanted }) => {
      try {
        const root = await (await navigator.storage.getDirectory()).getDirectoryHandle(folder)
        const id = (await (await (await root.getFileHandle('current')).getFile()).text()).trim()
        let dir = await (await root.getDirectoryHandle('vaults')).getDirectoryHandle(id)
        const parts = wanted.split('/')
        for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part)
        const handle = await dir.getFileHandle(parts.at(-1) ?? '')
        const pathLock = (at: string) =>
          [folder, 'path', id, at.normalize('NFC').toLowerCase().normalize('NFC')].join(':')
        const names = [
          ...new Set(parts.map((_, index) => pathLock(parts.slice(0, index + 1).join('/')))),
        ].sort()
        const acquire = async (index: number): Promise<string> => {
          const name = names[index]
          if (name === undefined) return (await handle.getFile()).text()
          return navigator.locks.request(name, { mode: 'shared' }, () => acquire(index + 1))
        }
        return await navigator.locks.request(
          [folder, 'vault', id].join(':'),
          { mode: 'shared' },
          () => acquire(0),
        )
      } catch {
        return undefined
      }
    },
    { folder: STORAGE_FOLDER, path },
  )
}

/** Stops the page's clock: from here no timer of the page fires (the 600 ms save included). */
async function stopClock(page: Page): Promise<void> {
  const at = await page.evaluate(() => Date.now())
  await page.clock.pauseAt(at + 50)
}

/** Places the caret at the end of the editor's last paragraph and types, with the clock stopped. */
async function typeAtEnd(page: Page, editor: Locator): Promise<void> {
  const paragraph = editor.locator('p').last()
  const box = await paragraph.boundingBox()
  if (box === null) throw new Error('no paragraph to type in')
  await paragraph.click({ position: { x: box.width - 1, y: box.height - 4 } })
  await stopClock(page)
  await page.keyboard.type(typed)
  await expect(editor).toContainText(typed.trim())
}

/** The file holds the typed text while the clock still stands. */
async function expectSavedByClosing(page: Page, path: string, before: string): Promise<void> {
  const expected = `${before.replace(/\n$/, '')}${typed}\n`
  await expect.poll(() => fileNow(page, path), { timeout: 10_000 }).toBe(expected)
}

test.describe('closing right after typing keeps the text (M1.4)', () => {
  test.beforeEach(async ({ app }) => {
    await app.page.clock.install()
  })

  test('closing the tab with its button', async ({ app }) => {
    const { page } = app
    await app.open()
    await vaultWith(page, { 'notes/Aula.md': 'Começo da frase.\n' })
    await openNote(page, 'notes/Aula.md')

    await typeAtEnd(page, editorIn(page))
    // The close button is for the pointer (hidden from assistive technology): found by its title.
    await page.getByTitle('Fechar Aula').click()
    await expect(page.getByRole('tab')).toHaveCount(0)

    await expectSavedByClosing(page, 'notes/Aula.md', 'Começo da frase.\n')
  })

  test('closing the tab from the palette', async ({ app }) => {
    const { page } = app
    await app.open()
    await vaultWith(page, { 'notes/Aula.md': 'Começo da frase.\n' })
    await openNote(page, 'notes/Aula.md')

    await typeAtEnd(page, editorIn(page))
    await press(page, 'Mod+k')
    const palette = page.getByRole('dialog', { name: 'Paleta de comandos' })
    await expect(palette).toBeVisible()
    await page.keyboard.type('>Fechar aba')
    await palette.getByRole('option', { name: 'Fechar aba', exact: true }).click()
    // The palette runs a command once it is gone, a timer after it leaves the page (its focus
    // returns first): the clock moves on that far, still well before the 600 ms save would fire.
    await expect(palette).toBeHidden()
    await page.clock.runFor(200)
    await expect.poll(() => page.evaluate(() => location.hash)).not.toContain('Aula')
    await expect(page.getByRole('tab')).toHaveCount(0)

    await expectSavedByClosing(page, 'notes/Aula.md', 'Começo da frase.\n')
  })

  test('going to another area', async ({ app }) => {
    const { page } = app
    await app.open()
    await vaultWith(page, { 'notes/Aula.md': 'Começo da frase.\n' })
    await openNote(page, 'notes/Aula.md')

    await typeAtEnd(page, editorIn(page))
    await page.getByRole('link', { name: 'Início' }).click()
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()

    await expectSavedByClosing(page, 'notes/Aula.md', 'Começo da frase.\n')
  })

  test('going to another note', async ({ app }) => {
    const { page } = app
    await app.open()
    await vaultWith(page, {
      'notes/Aula.md': 'Começo da frase.\n',
      'notes/Outra.md': 'Outra nota.\n',
    })
    await openNote(page, 'notes/Aula.md')

    await typeAtEnd(page, editorIn(page))
    await go(page, noteHash('notes/Outra.md'))
    await expect(page.getByRole('heading', { level: 1, name: 'Outra' })).toBeVisible()

    await expectSavedByClosing(page, 'notes/Aula.md', 'Começo da frase.\n')
  })

  test('closing the pane the note is in', async ({ app }) => {
    const { page } = app
    await app.open()
    await vaultWith(page, {
      'notes/Grafos.md': 'Vértices.\n',
      'notes/Heaps.md': 'Árvore.\n',
    })
    await openNote(page, 'notes/Grafos.md')
    await press(page, 'Mod+k')
    const palette = page.getByRole('dialog', { name: 'Paleta de comandos' })
    await page.keyboard.type('Heaps')
    await expect(palette.getByRole('option', { name: /^Heaps/ }).first()).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await page.keyboard.press('Shift+Enter')
    await expect(palette).toBeHidden()
    const right = page.getByRole('region', { name: /^Painel 2 de 2:/ })
    await expect(editorIn(right)).toContainText('Árvore.')

    await typeAtEnd(page, editorIn(right))
    await right.getByRole('button', { name: 'Fechar painel' }).click()
    await expect(page.getByRole('region', { name: /^Painel/ })).toHaveCount(0)

    await expectSavedByClosing(page, 'notes/Heaps.md', 'Árvore.\n')
  })
})
