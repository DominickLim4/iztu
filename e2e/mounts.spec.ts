import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { unzipSync } from 'fflate'
import { expect, test, vaultFiles, writeVaultFile } from './app/fixtures'
import { waitForCourseList } from './app/courses'

// A class's content shown on this device (a mount), in the built app on real browser storage: the
// mount is stored straight into the device's IndexedDB, as the app keeps it, and after a reload it
// shows in Cursos and Questões beside the person's own course, read-only (no Escrever, no edits),
// never in the notes' tree nor in a backup, and it goes away from Configurações › Dados.

const greeting = /^Bo(m dia|a tarde|a noite)\./
// Must match the app's mount store (src/platform/mounts/idb-mount-store.ts).
const MOUNTS_DATABASE = 'study-dom-mounts'

const OWN_COURSE: Record<string, string> = {
  'courses/minha/course.md':
    '---\ntype: course\nid: c-minha\ntitle: "Minha trilha"\n---\n- [[01-a|Começo]]\n',
  'courses/minha/01-a.md':
    '---\ntype: lesson\nid: l-a\ncourse: c-minha\ntitle: "Começo"\n---\nTexto meu.\n',
}

/** The mount: a course and a topic of questions, as a class would send them (synthetic). */
const MOUNT = {
  id: 'turma-manha-grafos',
  origin: { organization: 'org-sintetica', turma: 'turma-manha' },
  publication: 3,
  folder: 'turma-grafos',
  files: {
    'courses/course.md': [
      '---',
      'type: course',
      'id: c-turma',
      'title: "Grafos da turma"',
      '---',
      'Um curso da turma.',
      '',
      '## Base',
      '',
      '- [[01-intro|Introdução]]',
      '',
    ].join('\n'),
    'courses/01-intro.md': [
      '---',
      'type: lesson',
      'id: l-turma-1',
      'course: c-turma',
      'title: "Introdução"',
      '---',
      'Um grafo tem vértices e arestas.',
      '',
    ].join('\n'),
    'questions/grafos.md': [
      '# Grafos',
      '',
      '```quiz',
      'id: qm-1',
      'question: Do que um grafo é feito?',
      'options: ["Só de vértices", "Vértices e arestas"]',
      'answer: 1',
      '```',
      '',
    ].join('\n'),
  } as Record<string, string>,
}

/** Stores the mount the way the app's IndexedDB store does (one record, its files by version). */
async function storeMount(page: Page): Promise<void> {
  await page.evaluate(
    async ([database, mount]) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(database, 1)
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains('mounts')) {
            request.result.createObjectStore('mounts', { keyPath: 'id' })
          }
          if (!request.result.objectStoreNames.contains('files')) {
            request.result.createObjectStore('files')
          }
        }
        request.onsuccess = () => {
          resolve(request.result)
        }
        request.onerror = () => {
          reject(request.error ?? new Error('open failed'))
        }
      })
      const encoder = new TextEncoder()
      const storedAt = Date.now()
      const files = Object.entries(mount.files)
        .map(([path, text]) => ({ path, bytes: encoder.encode(text) }))
        .sort((a, b) => (a.path < b.path ? -1 : 1))
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['mounts', 'files'], 'readwrite')
        for (const file of files) {
          tx.objectStore('files').put(file.bytes.slice().buffer, [mount.id, storedAt, file.path])
        }
        tx.objectStore('mounts').put({
          id: mount.id,
          manifest: {
            id: mount.id,
            origin: mount.origin,
            publication: mount.publication,
            folder: mount.folder,
            storedAt,
            files: files.map((file) => ({ path: file.path, size: file.bytes.byteLength })),
          },
        })
        tx.oncomplete = () => {
          resolve()
        }
        tx.onerror = () => {
          reject(tx.error ?? new Error('write failed'))
        }
      })
      db.close()
    },
    [MOUNTS_DATABASE, MOUNT] as const,
  )
}

async function go(page: Page, hash: string): Promise<void> {
  await page.evaluate((target) => {
    location.hash = target
  }, hash)
}

const card = (page: Page, title: string) => page.locator('.crs-card').filter({ hasText: title })

test.describe('content of a class shown on this device', () => {
  test('shows in Cursos and Questões beside the own, read-only, out of the notes and the backup, and goes away', async ({
    app,
  }, testInfo) => {
    // One long walk through five screens and a backup.
    test.setTimeout(120_000)
    const { page } = app
    await app.open()
    await page.getByRole('button', { name: 'Começar' }).click()
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    for (const [path, text] of Object.entries(OWN_COURSE)) await writeVaultFile(page, path, text)
    await storeMount(page)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()

    // Cursos: both courses; the class's says it is read-only and offers only "Abrir".
    await page
      .getByRole('navigation', { name: 'Principal' })
      .getByRole('link', { name: 'Cursos' })
      .click()
    await waitForCourseList(page)
    await expect(card(page, 'Minha trilha')).toBeVisible()
    await expect(card(page, 'Grafos da turma')).toContainText('Só leitura')
    await expect(card(page, 'Minha trilha')).not.toContainText('Só leitura')
    await card(page, 'Grafos da turma')
      .getByRole('button', { name: 'Mais ações de Grafos da turma' })
      .click()
    await expect(page.getByRole('menuitem', { name: 'Abrir' })).toBeVisible()
    await expect(page.getByRole('menuitem', { name: 'Escrever' })).toHaveCount(0)
    await expect(page.getByRole('menuitem', { name: /lixeira/u })).toHaveCount(0)
    await page.keyboard.press('Escape')

    // The course: where it came from, its lesson read, no way to write it.
    await go(page, '#/courses/turma-grafos')
    await expect(page.getByRole('heading', { level: 1, name: 'Grafos da turma' })).toBeVisible()
    await expect(
      page.getByText(/Este curso veio de “turma-grafos” e é só para leitura/u),
    ).toBeVisible()
    await go(page, '#/courses/turma-grafos/01-intro')
    await expect(page.getByText('Um grafo tem vértices e arestas.')).toBeVisible()
    await expect(page.locator('.crs-reader-mounted')).toHaveText('Só leitura')
    await page.getByRole('button', { name: 'Mais ações do curso' }).click()
    await expect(page.getByRole('menuitemradio', { name: 'Escrever' })).toHaveCount(0)
    await expect(page.getByRole('menuitem', { name: /lixeira/u })).toHaveCount(0)
    await page.keyboard.press('Escape')
    // Asked for by its address, the writing mode still only reads.
    await go(page, '#/courses/turma-grafos/01-intro?escrever')
    await expect(page.getByText('Um grafo tem vértices e arestas.')).toBeVisible()
    await expect(page.locator('.crs-reader-mounted')).toBeVisible()

    // Questões: the class's topic, practised but not changed.
    await page
      .getByRole('navigation', { name: 'Principal' })
      .getByRole('link', { name: 'Questões' })
      .click()
    await expect(page.getByRole('heading', { level: 1, name: 'Questões' })).toBeVisible()
    await page.getByRole('link', { name: 'Grafos', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Grafos' })).toBeVisible()
    await expect(
      page.getByText(/Este tema veio de “turma-grafos” e é só para leitura/u),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: 'Mais ações de Grafos' })).toHaveCount(0)

    // Not in the vault: the notes' tree and the vault's files hold only the person's own.
    const files = Object.keys(await vaultFiles(page))
    expect(files.filter((path) => path.includes('turma-grafos'))).toEqual([])
    expect(files).toContain('courses/minha/course.md')

    // Not in a backup either.
    await go(page, '#/configuracoes/dados')
    await expect(page.getByRole('heading', { level: 1, name: 'Dados' })).toBeVisible()
    const downloading = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Fazer cópia de segurança' }).click()
    const zipPath = testInfo.outputPath('backup.zip')
    await (await downloading).saveAs(zipPath)
    const entries = Object.keys(unzipSync(new Uint8Array(await readFile(zipPath))))
    expect(entries).toContain('courses/minha/course.md')
    expect(entries.filter((path) => path.includes('turma-grafos'))).toEqual([])

    // Configurações › Dados lists it, and "Remover" takes it off this device.
    const mounts = page.getByRole('list', { name: 'Conteúdo de turma neste aparelho' })
    await expect(mounts.getByRole('listitem')).toHaveCount(1)
    await expect(mounts).toContainText('turma-grafos')
    await expect(mounts).toContainText('Publicação 3')
    await mounts.getByRole('button', { name: 'Remover “turma-grafos” deste aparelho' }).click()
    const dialog = page.getByRole('alertdialog', {
      name: 'Remover “turma-grafos” deste aparelho?',
    })
    await dialog.getByRole('button', { name: 'Remover' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByText('“turma-grafos” saiu deste aparelho.')).toBeVisible()

    await page
      .getByRole('navigation', { name: 'Principal' })
      .getByRole('link', { name: 'Cursos' })
      .click()
    await waitForCourseList(page)
    await expect(card(page, 'Minha trilha')).toBeVisible()
    await expect(card(page, 'Grafos da turma')).toHaveCount(0)
    // The person's own course was never touched.
    expect(Object.keys(await vaultFiles(page))).toEqual(expect.arrayContaining(files))
  })
})
