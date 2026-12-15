import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { axeSource } from './app/axe'
import { expect, test, vaultFiles, writeVaultFile } from './app/fixtures'
import { settled } from './app/settled'

// Linking notes from a selection (M5a), in the built app on real browser storage: "Criar nota"
// makes a note titled by the selected words, links them to it and opens it in a new tab, the old
// note kept open and saved; "Ligar a uma nota…" finds a note by search and links the words to it
// with the words as the alias, and the note pointed to lists the mention.

const greeting = /^Bo(m dia|a tarde|a noite)\./

async function createVault(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Começar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
}

/** Writes files behind the app's back, then reloads so the app reads them. */
async function seed(page: Page, files: Record<string, string>): Promise<void> {
  for (const [path, text] of Object.entries(files)) await writeVaultFile(page, path, text)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}

/** The text of every vault file, read straight from the browser's storage. */
async function filesNow(page: Page): Promise<Record<string, string>> {
  for (let attempt = 1; ; attempt++) {
    try {
      const files = await vaultFiles(page)
      return Object.fromEntries(
        Object.entries(files).map(([path, entry]) => [
          path.normalize('NFC'),
          entry.slice(entry.indexOf(' ') + 1),
        ]),
      )
    } catch (error) {
      if (attempt >= 5 || !/NotFoundError|NotReadableError/.test(String(error))) throw error
      await page.waitForTimeout(100)
    }
  }
}

async function fileText(page: Page, path: string): Promise<string | undefined> {
  return (await filesNow(page))[path]
}

async function openNote(page: Page, path: string): Promise<void> {
  await page.evaluate(
    (hash) => {
      location.hash = hash
    },
    `#/notes/${path.split('/').map(encodeURIComponent).join('/')}`,
  )
  const title = path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/, '')
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
  await expect(editor(page)).toBeVisible()
}

function editor(page: Page) {
  return page.getByRole('textbox', { name: /^Texto da nota/ })
}

function bar(page: Page) {
  return page.getByRole('toolbar', { name: 'Formatação' })
}

/** Selects `words` in the editor's text, as a drag over them would. */
async function selectWords(page: Page, words: string): Promise<void> {
  await editor(page).click()
  await editor(page).evaluate((root, needle) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      const at = node.textContent?.indexOf(needle) ?? -1
      if (at === -1) continue
      const range = document.createRange()
      range.setStart(node, at)
      range.setEnd(node, at + needle.length)
      const selection = window.getSelection()
      selection?.removeAllRanges()
      selection?.addRange(range)
      return
    }
    throw new Error(`no ${needle} in the note`)
  }, words)
}

/** The axe violations of the page as it is, as short lines. */
async function violations(page: Page): Promise<string[]> {
  await settled(page)
  const results = await new AxeBuilder({ page, axeSource })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  return results.violations.flatMap((violation) =>
    violation.nodes.map((node) =>
      `${violation.id}: ${node.target.join(' ')} ${node.any[0]?.message ?? ''}`.trim(),
    ),
  )
}

test.describe('linking notes from a selection', () => {
  test('"Criar nota" makes the note, links the words and opens it in a new tab', async ({
    app,
  }) => {
    const { page } = app
    await app.open()
    await createVault(page)
    await seed(page, { 'notes/Lagoa.md': 'O patinho nada na lagoa.\n' })
    await openNote(page, 'notes/Lagoa.md')

    await selectWords(page, 'patinho')
    await bar(page).getByRole('button', { name: 'Criar nota' }).click()

    // The new note, in a tab of its own beside the old one, with the keys.
    await expect(page.getByRole('heading', { level: 1, name: 'patinho' })).toBeVisible()
    await expect(editor(page)).toBeFocused()
    await expect(page.getByRole('tab', { name: 'patinho', exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await expect(page.getByRole('tab', { name: 'Lagoa', exact: true })).toBeVisible()
    await expect(page.locator('.app-topbar .app-announcement-line')).toContainText(
      'Nota “patinho” criada. O trecho agora leva a ela.',
    )

    // The old note, saved with the link; the new one, in the same folder.
    await expect.poll(() => fileText(page, 'notes/Lagoa.md')).toBe('O [[patinho]] nada na lagoa.\n')
    await expect.poll(() => fileText(page, 'notes/patinho.md')).toMatch(/^---\nid: \S+\n/u)

    await page.getByRole('tab', { name: 'Lagoa', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Lagoa' })).toBeVisible()
    await expect(editor(page).getByRole('link', { name: 'patinho' })).toBeVisible()
  })

  test('"Ligar a uma nota…" links the words to the note found, and it lists the mention', async ({
    app,
  }) => {
    const { page } = app
    await app.open()
    await createVault(page)
    await seed(page, {
      'notes/bichos/Animais.md': 'Bichos da lagoa.\n',
      'notes/Lagoa.md': 'O patinho nada na lagoa.\n',
    })
    await openNote(page, 'notes/Lagoa.md')

    await selectWords(page, 'patinho')
    await bar(page).getByRole('button', { name: 'Ligar a uma nota…' }).click()
    const picker = page.getByRole('dialog', { name: 'Ligar a uma nota' })
    await expect(picker).toBeVisible()
    await expect(picker).toHaveAccessibleDescription(
      '“patinho” continua escrito assim e passa a abrir a nota que você escolher.',
    )
    const search = picker.getByRole('combobox', { name: 'Buscar nota pelo título' })
    await expect(search).toBeFocused()
    await page.keyboard.type('anim')
    await expect(picker.getByRole('option', { name: /Animais/ })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(await violations(page)).toEqual([])
    await page.keyboard.press('Enter')

    await expect(picker).toBeHidden()
    await expect(editor(page)).toBeFocused()
    await expect(editor(page).getByRole('link', { name: 'patinho' })).toBeVisible()
    await expect
      .poll(() => fileText(page, 'notes/Lagoa.md'))
      .toBe('O [[Animais|patinho]] nada na lagoa.\n')

    // The note pointed to: the words, as a mention, from the note that holds them.
    await openNote(page, 'notes/bichos/Animais.md')
    const mentions = page.getByRole('complementary', { name: /^Menções/ })
    const mention = mentions.getByRole('link', { name: /Lagoa/ })
    await expect(mention).toBeVisible()
    await expect(mention.locator('mark')).toHaveText('patinho')
  })
})
