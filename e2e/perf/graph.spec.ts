import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import type { Files } from './data'
import {
  installProbes,
  perfState,
  record,
  resetProbes,
  waitForIndexReady,
  writeFiles,
} from './probes'
import { createVault, longTasksSince } from './steps'

// Grafo with 3,000 notes and 10,000 links: the time until the whole graph settles the first time
// (laid out from nothing, the physics on, every frame drawn) and when it opens again (from the
// places kept on the device), and how long the page's frames take meanwhile and while the person
// zooms, turns the sphere, passes the mouse over it, chooses a note (its fan of links, with the
// lights running along them) and leaves it to turn slowly by itself. A frame over 50 ms, or a long
// task, is a stutter.

const NOTES = 3000
const LINKS = 10_000

function lcg(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

/** NOTES notes in folders of 50, LINKS distinct links: most inside a folder or the next one. */
function graphVault(): Files {
  const random = lcg(42)
  const title = (i: number) => `No ${String(i).padStart(4, '0')}`
  const folder = (i: number) =>
    `notes/area ${String(Math.floor(i / 500))}/grupo ${String(Math.floor(i / 50))}`
  const targets: number[][] = Array.from({ length: NOTES }, () => [])
  const pairs = new Set<number>()
  while (pairs.size < LINKS) {
    const a = Math.floor(random() * NOTES)
    const near = random() < 0.75
    const b = near
      ? Math.min(NOTES - 1, Math.max(0, a - 60 + Math.floor(random() * 120)))
      : Math.floor(random() * NOTES)
    if (a === b) continue
    const key = Math.min(a, b) * NOTES + Math.max(a, b)
    if (pairs.has(key)) continue
    pairs.add(key)
    targets[a]?.push(b)
  }
  const files: Files = {}
  for (let i = 0; i < NOTES; i++) {
    const links = (targets[i] ?? []).map((j) => `[[${title(j)}]]`).join(', ')
    files[`${folder(i)}/${title(i)}.md`] =
      `---\ntags: [t${String(i % 12)}]\n---\nNota ${String(i)}.${links === '' ? '' : ` Ver ${links}.`}\n`
  }
  return files
}

/**
 * Runs in the page before its scripts: times each animation-frame callback (the canvas draws in
 * one), so a frame's work is measured apart from the time between frames.
 */
function timeFrameWork(): void {
  const work = { ms: [] as number[] }
  ;(window as unknown as { __work: typeof work }).__work = work
  const native = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = (callback) =>
    native((time) => {
      const started = performance.now()
      callback(time)
      work.ms.push(performance.now() - started)
    })
}

/** Starts counting the time between the page's frames, and the work done in each. */
async function watchFrames(page: Page): Promise<void> {
  await page.evaluate(() => {
    const state = { frames: [] as number[], last: performance.now(), on: true }
    ;(window as unknown as { __frames: typeof state }).__frames = state
    ;(window as unknown as { __work: { ms: number[] } }).__work.ms = []
    const tick = (now: number) => {
      if (!state.on) return
      state.frames.push(now - state.last)
      state.last = now
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
}

const tenths = (ms: number) => Math.round(ms * 10) / 10

async function framesSoFar(page: Page) {
  const { frames, work } = await page.evaluate(() => {
    const state = (window as unknown as { __frames: { frames: number[]; on: boolean } }).__frames
    state.on = false
    return {
      frames: state.frames,
      work: (window as unknown as { __work: { ms: number[] } }).__work.ms,
    }
  })
  const sorted = [...frames].sort((a, b) => a - b)
  const busy = work.filter((ms) => ms > 0.05).sort((a, b) => a - b)
  return {
    count: frames.length,
    maxMs: tenths(Math.max(0, ...frames)),
    p95Ms: tenths(sorted[Math.floor(sorted.length * 0.95)] ?? 0),
    over20: frames.filter((ms) => ms > 20).length,
    over50: frames.filter((ms) => ms > 50).length,
    /** The frame callbacks that did something (drew): how many, the longest, the 95th percentile. */
    drawn: busy.length,
    workMaxMs: tenths(busy.at(-1) ?? 0),
    workP95Ms: tenths(busy[Math.floor(busy.length * 0.95)] ?? 0),
  }
}

async function openGraph(page: Page): Promise<number> {
  const started = await page.evaluate(() => {
    location.hash = '#/grafo'
    return performance.now()
  })
  await expect(page.locator('.gr-stage[data-phase="settled"]')).toBeVisible({ timeout: 120_000 })
  return Math.round((await page.evaluate(() => performance.now())) - started)
}

/** A point of the canvas over a note (the pointer there is a hand), near `from`; null if none. */
async function notePoint(
  page: Page,
  box: { x: number; y: number; width: number; height: number },
  from: { x: number; y: number },
): Promise<{ x: number; y: number } | null> {
  const canvas = page.getByRole('application', { name: 'Grafo das notas' })
  for (let ring = 0; ring < 32; ring++) {
    for (let turn = 0; turn < 8; turn++) {
      const angle = (turn / 8) * Math.PI * 2
      const point = {
        x: Math.min(
          box.x + box.width - 40,
          Math.max(box.x + 40, from.x + ring * 7 * Math.cos(angle)),
        ),
        y: Math.min(
          box.y + box.height - 40,
          Math.max(box.y + 40, from.y + ring * 7 * Math.sin(angle)),
        ),
      }
      await page.mouse.move(point.x, point.y)
      const cursor = await canvas.evaluate((element) => (element as HTMLElement).style.cursor)
      if (cursor === 'pointer') return point
    }
  }
  return null
}

/** Grabs the drawing at `at` and drags it with speed, letting go while still moving: it turns. */
async function swing(page: Page, at: { x: number; y: number }, dx: number, dy: number) {
  await page.mouse.move(at.x, at.y)
  await page.mouse.down()
  for (let step = 1; step <= 20; step++) {
    await page.mouse.move(at.x + (dx * step) / 20, at.y + (dy * step) / 20)
    await page.waitForTimeout(12)
  }
  await page.mouse.up()
  // The turn goes on after the hand lets go, and slows down.
  await page.waitForTimeout(1600)
}

/** Rests the pointer on each point of a grid long enough for the light to come up and go. */
async function hoverSlowly(
  page: Page,
  box: { x: number; y: number; width: number; height: number },
) {
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 6; column++) {
      await page.mouse.move(
        box.x + ((column + 0.5) * box.width) / 6,
        box.y + ((row + 0.5) * box.height) / 3,
      )
      await page.waitForTimeout(240)
    }
  }
}

test('grafo: 3,000 notes and 10,000 links', async ({ app, browserName }) => {
  test.setTimeout(10 * 60_000)
  const { page } = app
  await page.addInitScript(timeFrameWork)
  await installProbes(page)
  await createVault(app)
  await writeFiles(page, graphVault())
  await app.open()
  await waitForIndexReady(page)

  // ---- first opening: laid out from nothing, every frame drawn ---------------------------------
  await resetProbes(page)
  let since = await page.evaluate(() => performance.now())
  await watchFrames(page)
  const firstMs = await openGraph(page)
  const firstFrames = await framesSoFar(page)
  const firstTasks = longTasksSince(await perfState(page), since)
  await expect(page.getByText('3.000 notas e 10.000 ligações')).toBeVisible()

  // ---- zoom, pan and hover ----------------------------------------------------------------------
  const canvas = page.getByRole('application', { name: 'Grafo das notas' })
  const box = await canvas.boundingBox()
  if (box === null) throw new Error('no canvas')
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const phase = async (run: () => Promise<void>) => {
    await page.waitForTimeout(300)
    await resetProbes(page)
    const from = await page.evaluate(() => performance.now())
    await watchFrames(page)
    await run()
    await page.waitForTimeout(300)
    const frames = await framesSoFar(page)
    return { frames, longTasks: longTasksSince(await perfState(page), from) }
  }
  await page.mouse.move(middle.x, middle.y)
  const zoomIn = await phase(async () => {
    for (let step = 0; step < 12; step++) {
      await page.mouse.wheel(0, -120)
      await page.waitForTimeout(30)
    }
  })
  const turn = await phase(async () => {
    await page.mouse.down()
    for (let step = 0; step < 30; step++) {
      await page.mouse.move(middle.x + step * 8, middle.y + step * 4)
    }
    await page.mouse.up()
  })
  const hoverNear = await phase(async () => {
    for (let row = 0; row < 6; row++) {
      for (let column = 0; column < 10; column++) {
        await page.mouse.move(
          box.x + ((column + 0.5) * box.width) / 10,
          box.y + ((row + 0.5) * box.height) / 6,
        )
      }
    }
  })
  const swingNear = await phase(async () => {
    await swing(page, middle, 220, 90)
    await swing(page, { x: middle.x + 220, y: middle.y + 90 }, -260, -60)
  })
  // A note chosen: the trip that brings it to the front, then its fan with the lights running.
  const chosen = await phase(async () => {
    const at = await notePoint(page, box, middle)
    if (at === null) throw new Error('no note under the pointer near the middle')
    await page.mouse.click(at.x, at.y)
    await expect(page.locator('.gr-card')).toBeVisible()
    await page.mouse.move(box.x + 8, box.y + box.height - 8)
    await page.waitForTimeout(3000)
    await page.keyboard.press('Escape')
  })
  const hoverNearSlow = await phase(async () => {
    await hoverSlowly(page, box)
  })
  const zoomOut = await phase(async () => {
    await page.mouse.move(middle.x, middle.y)
    for (let step = 0; step < 12; step++) {
      await page.mouse.wheel(0, 160)
      await page.waitForTimeout(30)
    }
  })
  const hoverFar = await phase(async () => {
    for (let row = 0; row < 6; row++) {
      for (let column = 0; column < 10; column++) {
        await page.mouse.move(
          box.x + ((column + 0.5) * box.width) / 10,
          box.y + ((row + 0.5) * box.height) / 6,
        )
      }
    }
  })
  const hoverFarSlow = await phase(async () => {
    await hoverSlowly(page, box)
  })
  const swingFar = await phase(async () => {
    const at = { x: box.x + 120, y: box.y + 120 }
    await swing(page, at, 260, 120)
    await swing(page, { x: at.x + 260, y: at.y + 120 }, -300, -80)
  })
  // Left alone: after a while the sphere turns slowly by itself, every frame drawn.
  const spinIdle = await phase(async () => {
    await page.mouse.move(box.x + box.width / 2, box.y - 20)
    await page.waitForTimeout(8000)
  })
  const interaction = {
    zoomIn,
    turn,
    hoverNear,
    swingNear,
    chosen,
    hoverNearSlow,
    zoomOut,
    hoverFar,
    hoverFarSlow,
    swingFar,
    spinIdle,
  }
  const moveFrames = {
    over50: Object.values(interaction).reduce((sum, one) => sum + one.frames.over50, 0),
    longTasks: Object.values(interaction).reduce((sum, one) => sum + one.longTasks.count, 0),
  }

  // ---- opening again: the places kept on the device --------------------------------------------
  await page.waitForTimeout(800)
  await page.evaluate(() => {
    location.hash = '#/'
  })
  await page.reload()
  await page.getByRole('heading', { level: 1 }).waitFor()
  await waitForIndexReady(page)
  await resetProbes(page)
  since = await page.evaluate(() => performance.now())
  await watchFrames(page)
  const againMs = await openGraph(page)
  const againFrames = await framesSoFar(page)
  const againTasks = longTasksSince(await perfState(page), since)
  await expect(page.locator('.gr-stage[data-kept]')).toBeVisible()

  const result = {
    notes: NOTES,
    links: LINKS,
    first: { settledMs: firstMs, frames: firstFrames, longTasks: firstTasks },
    interaction,
    again: { settledMs: againMs, frames: againFrames, longTasks: againTasks },
  }
  record(`graph-${browserName}`, String(NOTES), result)
  console.log(JSON.stringify(result, null, 2))

  expect(firstFrames.over50, 'frames over 50 ms while laying out').toBe(0)
  expect(moveFrames.over50, 'frames over 50 ms while zooming, turning, hovering, choosing').toBe(0)
  expect(moveFrames.longTasks, 'long tasks while zooming, turning, hovering, choosing').toBe(0)
  expect(againFrames.over50, 'frames over 50 ms opening again').toBe(0)
})
