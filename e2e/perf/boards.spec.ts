import type { Page } from '@playwright/test'
import { expect, test } from './fixture'
import {
  installProbes,
  perfState,
  record,
  resetProbes,
  waitForIndexReady,
  writeFiles,
} from './probes'
import { createVault, longTasksSince, timeTo } from './steps'

// A board with 1,000 objects and 1,000 arrows (Quadros, item 4 of the review's focus): the time
// until the canvas draws it all, and how long the page's frames take while it opens, while the
// person drags the empty canvas, zooms with the wheel (in and out) and presses "Ajustar à tela".
// The goal is no frame over 20 ms in Chromium while the camera moves (worst.over20 in the record).
// The check, as the graph's, fails only on a frame over 50 ms, so one missed goal does not stop
// npm run perf from writing its report. The objects sit on a grid with room between them: the
// empty points the drag grabs (on an object it would grab the object). A measurement, not a check
// of the suite: npm run perf (never in the CI).

const OBJECTS = 1000
const ARROWS = 1000
const COLUMNS = 40
const STEP_X = 320
const STEP_Y = 220
const BOARD = 'boards/Grande.canvas'

const idOf = (i: number) => `o${String(i).padStart(4, '0')}`

/**
 * OBJECTS objects on a grid of COLUMNS (six in ten sticky notes in the six colours, two texts, a
 * note and a link), each joined to its right neighbour and, down the first columns, to the one
 * below: ARROWS arrows, one in ten of the first with a label.
 */
function bigBoard(): string {
  const nodes: Record<string, unknown>[] = []
  for (let i = 0; i < OBJECTS; i++) {
    const at = { x: (i % COLUMNS) * STEP_X, y: Math.floor(i / COLUMNS) * STEP_Y }
    const id = idOf(i)
    const kind = i % 10
    if (kind < 6) {
      nodes.push({
        id,
        type: 'text',
        text: `Ideia ${String(i)}\n\nUm post-it com duas linhas.`,
        ...at,
        width: 220,
        height: 140,
        color: String((i % 6) + 1),
        iztu: { kind: 'sticky' },
      })
    } else if (kind < 8) {
      nodes.push({ id, type: 'text', text: `Texto ${String(i)}`, ...at, width: 220, height: 80 })
    } else if (kind === 8) {
      nodes.push({
        id,
        type: 'file',
        file: `notes/Nota ${String(i)}.md`,
        ...at,
        width: 220,
        height: 80,
      })
    } else {
      nodes.push({
        id,
        type: 'link',
        url: `https://example.com/${String(i)}`,
        ...at,
        width: 220,
        height: 80,
      })
    }
  }
  const edges: Record<string, unknown>[] = []
  for (let i = 0; i < OBJECTS && edges.length < ARROWS; i++) {
    if (i % COLUMNS === COLUMNS - 1) continue
    edges.push({
      id: `e${String(edges.length).padStart(4, '0')}`,
      fromNode: idOf(i),
      fromSide: 'right',
      toNode: idOf(i + 1),
      toSide: 'left',
      ...(edges.length % 10 === 0 ? { label: 'depois' } : {}),
    })
  }
  // Then down the first columns, each object to the one below, until there are ARROWS.
  const rows = Math.ceil(OBJECTS / COLUMNS)
  for (let at = 0; edges.length < ARROWS; at++) {
    const column = Math.floor(at / (rows - 1))
    const row = at % (rows - 1)
    edges.push({
      id: `e${String(edges.length).padStart(4, '0')}`,
      fromNode: idOf(row * COLUMNS + column),
      fromSide: 'bottom',
      toNode: idOf((row + 1) * COLUMNS + column),
      toSide: 'top',
    })
  }
  return `${JSON.stringify({ nodes, edges }, null, '\t')}\n`
}

/** Runs in the page before its scripts: times each animation-frame callback. */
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
    drawn: busy.length,
    workMaxMs: tenths(busy.at(-1) ?? 0),
    workP95Ms: tenths(busy[Math.floor(busy.length * 0.95)] ?? 0),
  }
}

interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** A point of the canvas over nothing (React Flow's pane itself), near `from`. */
async function emptyPoint(page: Page, box: Box, from: { x: number; y: number }) {
  const found = await page.evaluate(
    ([area, start]) => {
      for (let ring = 0; ring < 40; ring++) {
        for (let turn = 0; turn < 16; turn++) {
          const angle = (turn / 16) * Math.PI * 2
          const x = Math.min(
            area.x + area.width - 60,
            Math.max(area.x + 60, start.x + ring * 6 * Math.cos(angle)),
          )
          const y = Math.min(
            area.y + area.height - 60,
            Math.max(area.y + 60, start.y + ring * 6 * Math.sin(angle)),
          )
          const element = document.elementFromPoint(x, y)
          if (element?.classList.contains('react-flow__pane') === true) return { x, y }
        }
      }
      return null
    },
    [box, from] as const,
  )
  if (found === null) throw new Error('no empty point on the canvas')
  return found
}

const boardHash = `#/quadros/${BOARD.split('/').map(encodeURIComponent).join('/')}`

test('quadros: 1,000 objects and 1,000 arrows', async ({ app, browserName }) => {
  test.skip(process.env['CI'] !== undefined, 'a measurement: never in the CI')
  test.setTimeout(10 * 60_000)
  const { page } = app
  await page.addInitScript(timeFrameWork)
  await installProbes(page)
  await createVault(app)
  await writeFiles(page, { [BOARD]: bigBoard() })
  await app.open()
  await waitForIndexReady(page)

  // ---- opening: the canvas loads, then draws every object and arrow ---------------------------
  await resetProbes(page)
  const since = await page.evaluate(() => performance.now())
  await watchFrames(page)
  const openMs = await timeTo(
    page,
    boardHash,
    `document.querySelectorAll('.react-flow__node').length === ${String(OBJECTS)} && document.querySelectorAll('.react-flow__edge').length === ${String(ARROWS)}`,
  )
  // React Flow fits the board to the screen once it has measured it.
  await page.waitForTimeout(600)
  const openFrames = await framesSoFar(page)
  const openTasks = longTasksSince(await perfState(page), since)

  const canvas = page.getByRole('region', { name: 'Quadro Grande', exact: true })
  const box = await canvas.boundingBox()
  if (box === null) throw new Error('no canvas')
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const phase = async (run: () => Promise<void>) => {
    await page.waitForTimeout(300)
    await resetProbes(page)
    const from = await page.evaluate(() => performance.now())
    await watchFrames(page)
    await run()
    await page.waitForTimeout(400)
    const frames = await framesSoFar(page)
    return { frames, longTasks: longTasksSince(await perfState(page), from) }
  }
  const drag = async (dx: number, dy: number) => {
    const at = await emptyPoint(page, box, middle)
    await page.mouse.move(at.x, at.y)
    await page.mouse.down()
    // About a frame between moves, as a hand drags.
    for (let step = 1; step <= 30; step++) {
      await page.mouse.move(at.x + (dx * step) / 30, at.y + (dy * step) / 30)
      await page.waitForTimeout(16)
    }
    await page.mouse.up()
  }
  const wheel = async (deltaY: number) => {
    await page.mouse.move(middle.x, middle.y)
    for (let step = 0; step < 12; step++) {
      await page.mouse.wheel(0, deltaY)
      await page.waitForTimeout(30)
    }
  }

  const panFar = await phase(() => drag(240, 120))
  const zoomIn = await phase(() => wheel(-120))
  const panNear = await phase(() => drag(-260, -100))
  const zoomOut = await phase(() => wheel(160))
  // The pointer reaches the button first (its tooltip comes and settles), then presses it.
  const fitButton = page.getByRole('button', { name: 'Ajustar à tela' })
  const reach = await phase(async () => {
    await fitButton.hover()
    await page.waitForTimeout(800)
  })
  const fit = await phase(async () => {
    await fitButton.click()
    // The camera glides for 200 ms.
    await page.waitForTimeout(300)
  })
  const interaction = { panFar, zoomIn, panNear, zoomOut, reach, fit }
  const moving = Object.values(interaction)

  const result = {
    objects: OBJECTS,
    arrows: ARROWS,
    open: { drawnMs: openMs, frames: openFrames, longTasks: openTasks },
    interaction,
    worst: {
      maxMs: Math.max(...moving.map((one) => one.frames.maxMs)),
      over20: moving.reduce((sum, one) => sum + one.frames.over20, 0),
      over50: moving.reduce((sum, one) => sum + one.frames.over50, 0),
    },
  }
  record(`boards-${browserName}`, String(OBJECTS), result)
  console.log(JSON.stringify(result, null, 2))

  expect(result.worst.over50, 'frames over 50 ms while dragging, zooming and fitting').toBe(0)
})
