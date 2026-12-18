import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

// Draws the Mac app's icon into src-tauri/icons/: the app's icon (src-tauri/icons/icon.png, the
// rounded yellow tile with the Z that build/icons.ts draws at 1024 px) in the shape macOS gives
// app icons: a tile of 824 px with a soft shadow, centred on a transparent 1024 px square, so it
// sits in the Dock and in Finder at the size of the system's own icons. Then `tauri icon` packs it
// into icon.icns, with the small sizes redrawn from the 16 px drawing. Needs macOS (`iconutil`).
// Run with `node build/macos-icon.ts` after build/icons.ts.

const CANVAS = 1024
const TILE = 824

/**
 * The small sizes of icon.icns (Finder's list, Spotlight), named as `iconutil` names them, with
 * their width in pixels. They are drawn from the 16 px drawing (public/icons/favicon.svg), whose
 * cuts stay open; shrinking the 1024 px picture closes them.
 */
const SMALL = [
  { file: 'icon_16x16.png', size: 16 },
  { file: 'icon_16x16@2x.png', size: 32 },
  { file: 'icon_32x32.png', size: 32 },
]

const root = new URL('..', import.meta.url)
const icons = fileURLToPath(new URL('src-tauri/icons/', root))
const dataUrl = (type: string, file: string): string =>
  `data:${type};base64,${readFileSync(file).toString('base64')}`
const large = dataUrl('image/png', join(icons, 'icon.png'))
const small = dataUrl('image/svg+xml', fileURLToPath(new URL('public/icons/favicon.svg', root)))

/** The tile from `source`, in the Mac's shape on a transparent square `canvas` px wide. */
async function draw(
  browser: Awaited<ReturnType<typeof chromium.launch>>,
  source: string,
  canvas: number,
  path: string,
): Promise<void> {
  const px = (value: number): string => `${String((value * canvas) / CANVAS)}px`
  const tab = await browser.newPage({
    viewport: { width: canvas, height: canvas },
    deviceScaleFactor: 1,
  })
  await tab.setContent(`<!doctype html><html><head><style>
html, body { margin: 0; background: transparent; }
.canvas { width: ${px(CANVAS)}; height: ${px(CANVAS)}; display: flex;
  align-items: center; justify-content: center; }
.tile { width: ${px(TILE)}; height: ${px(TILE)};
  filter: drop-shadow(0 ${px(10)} ${px(12)} rgb(0 0 0 / 0.22)); }
</style></head><body><div class="canvas">
<img class="tile" alt="" src="${source}"></div></body></html>`)
  await tab.locator('.tile').evaluate((image: HTMLImageElement) => image.decode())
  await tab.locator('.canvas').screenshot({ path, omitBackground: true })
  await tab.close()
}

const work = mkdtempSync(join(tmpdir(), 'study-dom-icon-'))
try {
  const drawn = join(work, 'macos-1024.png')
  const iconset = join(work, 'icon.iconset')
  const browser = await chromium.launch()
  try {
    await draw(browser, large, CANVAS, drawn)
    const out = join(work, 'out')
    execFileSync('npx', ['tauri', 'icon', drawn, '--output', out], { stdio: 'inherit' })
    execFileSync('iconutil', ['-c', 'iconset', join(out, 'icon.icns'), '-o', iconset])
    for (const { file, size } of SMALL) await draw(browser, small, size, join(iconset, file))
  } finally {
    await browser.close()
  }
  execFileSync('iconutil', ['-c', 'icns', iconset, '-o', join(icons, 'icon.icns')])
} finally {
  rmSync(work, { recursive: true, force: true })
}
console.log(`icon.icns written to ${icons}`)
