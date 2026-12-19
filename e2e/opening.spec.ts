import type { Locator, Page } from '@playwright/test'
import { expect, test, vaultFiles } from './app/fixtures'

// The opening: once, after a vault is created on this device (with the guides on), a safe opens
// and asks "O que você estuda?"; then "Quais áreas você quer usar?", marked by the answer, and
// Continuar keeps the choice in the vault; then the areas kept appear as thought balloons under
// "Por onde quer começar?". Choosing one goes there; "Pular", "Explorar sozinho" and Esc stay on
// Início (before Continuar, keeping nothing). It never plays again.

// A device that never chose anything: the guides are on (the fixture turns them off by default).
test.use({ device: {} })

const greeting = /^Bo(m dia|a tarde|a noite)\./
const AREAS = ['Notas', 'Fontes', 'Roadmaps', 'Flashcards', 'Problemas', 'Tarefas', 'Blog']

/** The opening, at whichever step. */
function opening(page: Page): Locator {
  return page.locator('.opening[role="dialog"]')
}

function fieldStep(page: Page): Locator {
  return page.getByRole('dialog', { name: 'O que você estuda?' })
}

function areasStep(page: Page): Locator {
  return page.getByRole('dialog', { name: 'Quais áreas você quer usar?' })
}

function balloonsStep(page: Page): Locator {
  return page.getByRole('dialog', { name: 'Por onde quer começar?' })
}

/** The guide of an area, which starts once the opening is gone (e2e/guides.spec.ts). */
function guide(page: Page, area: string): Locator {
  return page.getByRole('dialog', { name: `Guia de ${area}` })
}

function balloon(page: Page, name: string): Locator {
  return balloonsStep(page).getByRole('button', { name: new RegExp(`^${name}\\b`) })
}

async function createVault(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Começar' }).click()
  await expect(fieldStep(page)).toBeVisible()
}

/** Answers the first two steps: `field` (a card's name), then Continuar with its marks. */
async function answer(page: Page, field: string): Promise<void> {
  await fieldStep(page)
    .getByRole('button', { name: new RegExp(`^${field}`) })
    .click()
  await areasStep(page).getByRole('button', { name: 'Continuar' }).click()
  await expect(balloonsStep(page)).toBeVisible()
}

/** The answer kept in the vault's settings, if any. */
async function storedField(page: Page): Promise<unknown> {
  const entry = (await vaultFiles(page))['.studydom/settings.json']
  if (entry === undefined) return undefined
  const settings = JSON.parse(entry.slice(entry.indexOf(' ') + 1)) as {
    study?: { field?: unknown }
  }
  return settings.study?.field
}

/** What the device says about the opening. */
async function openingKey(page: Page): Promise<unknown> {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open('study-dom-local')
        request.onsuccess = () => {
          const db = request.result
          const get = db.transaction('values').objectStore('values').get('opening')
          get.onsuccess = () => {
            db.close()
            resolve(get.result)
          }
          get.onerror = () => {
            reject(new Error('no value'))
          }
        }
        request.onerror = () => {
          reject(new Error('no device store'))
        }
      }),
  )
}

/** What must stay put while the pointer moves over the balloons. */
async function layout(page: Page) {
  return page.evaluate(() => {
    const layer = document.querySelector<HTMLElement>('.opening')
    const safe = document.querySelector<HTMLElement>('.opening-safe')?.getBoundingClientRect()
    return {
      top: layer?.scrollTop,
      left: layer?.scrollLeft,
      width: layer?.clientWidth,
      height: layer?.clientHeight,
      safe: safe === undefined ? null : [safe.x, safe.y, safe.width, safe.height].map(Math.round),
    }
  })
}

/**
 * From now on, every frame: notes any frame where Início shows with the opening not fully over it,
 * or where the opening is there but see-through. Read with `frames`.
 */
function watchFrames(): void {
  const seen = { frames: 0, covered: 0, uncovered: [] as string[] }
  ;(window as unknown as { openingFrames: typeof seen }).openingFrames = seen
  const hello = /^Bo(m dia|a tarde|a noite)\./
  const tick = () => {
    seen.frames += 1
    const layer = document.querySelector('.opening')
    const opaque = layer !== null && getComputedStyle(layer).opacity === '1'
    const home = [...document.querySelectorAll('h1')].some((title) => hello.test(title.textContent))
    if (opaque) seen.covered += 1
    if (layer !== null && !opaque) seen.uncovered.push(`frame ${String(seen.frames)}: see-through`)
    else if (home && !opaque) seen.uncovered.push(`frame ${String(seen.frames)}: Início uncovered`)
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

async function frames(page: Page): Promise<{ covered: number; uncovered: string[] }> {
  return page.evaluate(
    () =>
      (window as unknown as { openingFrames: { covered: number; uncovered: string[] } })
        .openingFrames,
  )
}

test.describe('the opening', () => {
  test('shows once after the vault is created, and a balloon goes to its area', async ({ app }) => {
    const { page } = app
    await app.open()
    await createVault(page)
    // The skip is there from the first frame; once the cards are in (about 4.4 s) the keyboard is
    // on the first one.
    await expect(opening(page).getByRole('button', { name: 'Pular' })).toBeVisible()
    await expect(fieldStep(page).getByRole('button', { name: /^Estudos gerais/ })).toBeFocused({
      timeout: 10_000,
    })
    await answer(page, 'Desenvolvimento de software')

    const balloons = balloonsStep(page).getByRole('list', { name: 'Por onde quer começar?' })
    await expect(balloons.getByRole('button')).toHaveCount(AREAS.length)
    for (const [index, name] of AREAS.entries()) {
      await expect(balloons.getByRole('button').nth(index)).toHaveAccessibleName(
        new RegExp(`^${name}\\b`),
      )
    }
    // The step's title has the keyboard; the arrows go round the balloons.
    await expect(balloonsStep(page).getByRole('heading', { level: 2 })).toBeFocused()
    await balloon(page, 'Notas').focus()
    await page.keyboard.press('ArrowRight')
    await expect(balloon(page, 'Fontes')).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('ArrowLeft')
    await expect(balloon(page, 'Blog')).toBeFocused()

    await balloon(page, 'Roadmaps').click()
    await expect(opening(page)).toHaveCount(0)
    await expect(page).toHaveURL(/#\/tracks$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Roadmaps' })).toBeVisible()
    await expect.poll(() => openingKey(page)).toBe('done')
    // The area's guide starts once the opening is gone.
    await expect(guide(page, 'Roadmaps')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(guide(page, 'Roadmaps')).toHaveCount(0)

    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Roadmaps' })).toBeVisible()
    await page.goto(`${app.server.url}#/`)
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await expect(opening(page)).toHaveCount(0)
  })

  test('covers the app from its very first frame, after Começar and after a reload', async ({
    app,
  }) => {
    const { page } = app
    await app.open()
    await page.evaluate(watchFrames)
    await createVault(page)
    await page.waitForTimeout(600)
    const created = await frames(page)
    expect(created.uncovered).toEqual([])
    expect(created.covered).toBeGreaterThan(0)

    // A reload while it still plays: the app starts under it.
    await page.addInitScript(watchFrames)
    await page.reload()
    await expect(opening(page)).toBeVisible()
    await page.waitForTimeout(600)
    const reloaded = await frames(page)
    expect(reloaded.uncovered).toEqual([])
    expect(reloaded.covered).toBeGreaterThan(0)
  })

  test('Pular lands on Início, from the first frame', async ({ app }) => {
    const { page } = app
    await app.open()
    await page.getByRole('button', { name: 'Começar' }).click()
    await opening(page).getByRole('button', { name: 'Pular' }).click()
    await expect(opening(page)).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeFocused()
    await expect.poll(() => openingKey(page)).toBe('done')
    // Início's guide follows, and gives the keyboard back to the title when it ends.
    await expect(guide(page, 'Início')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(guide(page, 'Início')).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeFocused()

    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await expect(opening(page)).toHaveCount(0)
  })

  test('Esc and Explorar sozinho stay on Início', async ({ app }) => {
    const { page } = app
    await app.open()
    await createVault(page)
    await page.keyboard.press('Escape')
    await expect(opening(page)).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await expect.poll(() => openingKey(page)).toBe('done')
  })

  test('the answer and the areas left on are kept in the vault, and follow the app', async ({
    app,
  }) => {
    const { page } = app
    await app.open()
    await createVault(page)
    await fieldStep(page)
      .getByRole('button', { name: /^Medicina/ })
      .click()
    const areas = areasStep(page)
    await expect(areas.getByRole('checkbox', { name: 'Problemas', exact: true })).not.toBeChecked()
    await expect(areas.getByRole('checkbox', { name: 'Grafo', exact: true })).toBeChecked()
    await areas.getByRole('button', { name: 'Continuar' }).click()

    await expect(balloonsStep(page)).toBeVisible()
    await expect(balloon(page, 'Fontes')).toBeVisible()
    await expect(balloon(page, 'Problemas')).toHaveCount(0)
    await expect(balloon(page, 'Blog')).toHaveCount(0)
    await balloonsStep(page).getByRole('button', { name: 'Explorar sozinho' }).click()
    await expect(opening(page)).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()

    const bar = page.getByRole('menubar')
    await expect(bar.getByRole('menuitem', { name: 'Fontes' })).toBeVisible()
    await expect(bar.getByRole('menuitem', { name: 'Problemas' })).toHaveCount(0)
    await expect.poll(() => storedField(page)).toBe('medicine')

    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await expect(opening(page)).toHaveCount(0)
    await expect(bar.getByRole('menuitem', { name: 'Fontes' })).toBeVisible()
    await expect(bar.getByRole('menuitem', { name: 'Problemas' })).toHaveCount(0)

    await bar.getByRole('menuitem', { name: 'Configurações' }).click()
    const section = page.getByRole('group', { name: 'Áreas do app' })
    await expect(section.getByRole('switch', { name: 'Mostrar Problemas' })).not.toBeChecked()
    await expect(section.getByRole('switch', { name: 'Mostrar Entrevistas' })).not.toBeChecked()
    await expect(section.getByRole('switch', { name: 'Mostrar Grafo' })).toBeChecked()
  })

  test('Pular at the second step keeps nothing', async ({ app }) => {
    const { page } = app
    await app.open()
    await createVault(page)
    await fieldStep(page)
      .getByRole('button', { name: /^Medicina/ })
      .click()
    await areasStep(page).getByRole('button', { name: 'Pular' }).click()
    await expect(opening(page)).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await expect(
      page.getByRole('menubar').getByRole('menuitem', { name: 'Problemas' }),
    ).toBeVisible()
    await expect.poll(() => openingKey(page)).toBe('done')
    expect(await storedField(page)).toBeUndefined()
  })

  test('hovering the balloons moves nothing else', async ({ app }) => {
    const { page } = app
    await page.setViewportSize({ width: 1440, height: 900 })
    await app.open()
    await createVault(page)
    await answer(page, 'Desenvolvimento de software')
    // Once the balloons are in (about 1.3 s after their step comes).
    await page.waitForTimeout(1900)
    const before = await layout(page)
    for (const name of AREAS) {
      await balloon(page, name).hover()
      await page.mouse.move(0, 0, { steps: 1 })
      await balloon(page, name).hover({ position: { x: 8, y: 30 } })
      await page.waitForTimeout(250)
      expect(await layout(page)).toEqual(before)
    }
  })

  test('under reduced motion it still works', async ({ app }) => {
    const { page } = app
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await app.open()
    await createVault(page)
    await expect(fieldStep(page).getByRole('button', { name: /^Estudos gerais/ })).toBeFocused()
    await answer(page, 'Estudos gerais')
    await expect(balloon(page, 'Flashcards')).toBeVisible()
    await expect(balloon(page, 'Problemas')).toHaveCount(0)
    await expect(balloonsStep(page).getByRole('heading', { level: 2 })).toBeFocused()
    await balloonsStep(page).getByRole('button', { name: 'Explorar sozinho' }).click()
    await expect(opening(page)).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
  })
})

test.describe('the opening with the sidebar, on a phone', () => {
  test.use({ device: { 'nav-mode': 'sidebar' }, viewport: { width: 390, height: 844 } })

  test('fits the screen and goes to the chosen area', async ({ app }) => {
    const { page } = app
    await app.open()
    await createVault(page)
    const medicine = fieldStep(page).getByRole('button', { name: /^Medicina/ })
    await expect(medicine).toBeInViewport()
    await medicine.click()
    // The areas scroll inside the layer; the way on stays in reach.
    await expect(areasStep(page).getByRole('button', { name: 'Continuar' })).toBeInViewport()
    await expect(areasStep(page).getByRole('button', { name: 'Voltar' })).toBeInViewport()
    await areasStep(page).getByRole('button', { name: 'Continuar' }).click()
    const flashcards = balloon(page, 'Flashcards')
    await expect(flashcards).toBeInViewport()
    await expect(opening(page).getByRole('button', { name: 'Explorar sozinho' })).toBeInViewport()
    const box = await opening(page).boundingBox()
    expect(box?.width).toBe(390)
    await flashcards.click()
    await expect(opening(page)).toHaveCount(0)
    await expect(page).toHaveURL(/#\/flashcards/)
  })
})

test.describe('the opening with the guides off', () => {
  test.use({ device: { guides: 'off' } })

  test('does not play', async ({ app }) => {
    const { page } = app
    await app.open()
    await page.getByRole('button', { name: 'Começar' }).click()
    await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
    await expect(opening(page)).toHaveCount(0)
  })
})
