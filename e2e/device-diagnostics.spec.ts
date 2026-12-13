import type { Page } from '@playwright/test'
import { expect, test, vaultFiles } from './app/fixtures'

// Configurações › Sobre › Diagnóstico do aparelho in the built app, at its address: "Medir" lists
// every measure (Argon2id included: its worker and WebAssembly under the app's content policy),
// asks nothing of any other origin and leaves the vault as it was; a second
// measurement reads the test key back; "Copiar resultado" puts the fixed text on the clipboard
// (Chromium grants it here; elsewhere the text may come selected instead); "Apagar dados do
// diagnóstico" removes the test key's database and folder.

const greeting = /^Bo(m dia|a tarde|a noite)\./
const NAME = 'study-dom-diagnostics'

async function go(page: Page, hash: string): Promise<void> {
  await page.evaluate((target) => {
    location.hash = target
  }, hash)
}

async function kept(page: Page): Promise<{ database: boolean; folder: boolean }> {
  return page.evaluate(async (name) => {
    const databases = await indexedDB.databases()
    const root = await navigator.storage.getDirectory()
    const folder = await root.getDirectoryHandle(name).then(
      () => true,
      () => false,
    )
    return { database: databases.some((database) => database.name === name), folder }
  }, NAME)
}

test.describe('diagnóstico do aparelho', () => {
  test('measures, reads the key back, copies the result and clears what it kept', async ({
    app,
    browserName,
  }) => {
    // Argon2id takes a few seconds per set, twice (A, B and C, each four times).
    test.setTimeout(240_000)
    const { page } = app
    await app.open()
    await page.getByRole('button', { name: 'Começar' }).click()
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    const vaultBefore = await vaultFiles(page)

    await go(page, '#/configuracoes/sobre')
    await expect(page.getByRole('heading', { level: 1, name: 'Sobre' })).toBeVisible()
    const row = page.getByRole('region', { name: 'Diagnóstico do aparelho' })
    await expect(row).toContainText('Nada sai do aparelho')

    const origins = new Set<string>()
    page.on('request', (request) => origins.add(new URL(request.url()).origin))
    await row.getByRole('button', { name: 'Medir', exact: true }).click()
    const status = row.getByRole('status').filter({ hasText: /^Medido em/ })
    await expect(status).toBeVisible({ timeout: 180_000 })

    const results = row.getByRole('group', { name: 'Resultado do diagnóstico' })
    for (const label of [
      'Aparelho e navegador',
      'Espaço do site',
      'Arquivos do app (OPFS)',
      'Banco do navegador (IndexedDB)',
      'Criptografia',
      'Velocidade (PBKDF2)',
      'Chave da senha (Argon2id)',
      'Uso offline (service worker)',
    ]) {
      await expect(results.getByRole('term').filter({ hasText: label })).toBeVisible()
    }
    await expect(results).toContainText('Gravou e releu 1 MB')
    await expect(results).toContainText('Criada agora')
    await expect(results).toContainText(/19 MiB, 2 passadas, paralelismo 1: [\d.]+ ms \(a primeira/)
    // Nothing asked of another origin, nothing written into the vault.
    expect([...origins].filter((origin) => origin !== app.server.origin)).toEqual([])
    expect(await vaultFiles(page)).toEqual(vaultBefore)
    expect(await kept(page)).toEqual({ database: true, folder: false })

    // The app opened again: the key is the one kept.
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Sobre' })).toBeVisible()
    await row.getByRole('button', { name: 'Medir', exact: true }).click()
    await expect(status).toBeVisible({ timeout: 180_000 })
    await expect(results).toContainText('Relida; criada em')
    await expect(results).toContainText('Decifrou o texto de teste')

    if (browserName === 'chromium') {
      await app.context.grantPermissions(['clipboard-read', 'clipboard-write'], {
        origin: app.server.origin,
      })
    }
    await row.getByRole('button', { name: 'Copiar resultado' }).click()
    const copied = row.getByRole('status').filter({ hasText: 'Resultado copiado' })
    const byHand = row.getByRole('textbox', { name: 'Texto do resultado' })
    if (browserName === 'chromium') {
      await expect(copied).toBeVisible()
      const text = await page.evaluate(() => navigator.clipboard.readText())
      const lines = text.split('\n')
      expect(lines[0]).toBe('study-dom: diagnóstico do aparelho')
      expect(lines[1]).toMatch(/^versão: \d+\.\d+\.\d+/)
      expect(lines).toHaveLength(14)
      expect(lines).toContainEqual(expect.stringMatching(/^opfs: ok \d+ ms; /))
      expect(lines).toContainEqual(expect.stringMatching(/^crypto\.key-kept: ok .*state="relida"/))
      expect(lines).toContainEqual(
        expect.stringMatching(/^argon2: ok \d+ ms; .*a="m=19456 t=2 p=1"; aFirstMs=\d+; aMs=\d+/),
      )
    } else {
      await expect(copied.or(byHand)).toBeVisible()
    }

    await row.getByRole('button', { name: 'Apagar dados do diagnóstico' }).click()
    const dialog = page.getByRole('alertdialog', { name: 'Apagar dados do diagnóstico?' })
    await dialog.getByRole('button', { name: 'Apagar dados do diagnóstico' }).click()
    await expect(row.getByRole('status').filter({ hasText: 'apagados' })).toBeVisible()
    await expect.poll(() => kept(page)).toEqual({ database: false, folder: false })
    expect(await vaultFiles(page)).toEqual(vaultBefore)
  })
})
