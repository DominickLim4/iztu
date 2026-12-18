import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

// Draws the app's icons: Dobra, the folded Z of the Iztu brand (brand/README.md), in black on the
// brand's yellow tile, the same icons the site uses (site/public/icons/). Two drawings: above
// 32 px, the Z on the 38 grid of the mark beside the name in the top bar (src/app/shell/
// BrandMark.tsx), placed on the tile as brand/icons/app.svg places it; up to 32 px, the 16 px
// drawing of brand/icons/favicon.svg, whose two diagonal cuts are opened so they survive. Run
// again with `node build/icons.ts` after changing them. It writes public/icons/ and the desktop
// icons in src-tauri/icons/ (the PNGs and icon.ico, each size drawn from the shapes, not shrunk
// from a large picture, which blurs the cuts at 16 to 32 px); the Mac's icon.icns is then made
// from icon.png (1024 px) by build/macos-icon.ts.

const TILE = '#ffc013'
const INK = '#0a0a0a'

/** The Z on its 38 grid: the folded strip, then the two pieces its folds leave. */
const MARK = [
  'M3 5h27c4.6 0 7 5.7 3.5 9L10 35h-1C4 35 2 29.6 5.6 26l15-13H3Z',
  'M13.6 35 23 27h12v8ZM3 16h10.4L3 25Z',
]

/** The tile is 52 wide; the Z sits 7 in and 6 down, so its ink is centred to the eye. */
const SIDE = 52
const MARK_AT = 'translate(7 6)'

/** The Mac's and Windows' rounded tile: 226 of 1024, close to the system's own icons. */
const ROUND = (SIDE * 226) / 1024

/**
 * Inside a mask (Android) only a circle of 40% of the side around the centre is sure to show.
 * At full size the Z's corners reach 42% of the side from the centre; 0.86 brings them to 36%.
 */
const MASKABLE_SCALE = 0.86

/** brand/icons/favicon.svg, byte for byte: the drawing for 16 and 32 px. */
const FAVICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="#0a0a0a" role="img" aria-label="Iztu">\n' +
  '<rect width="16" height="16" rx="3" fill="#ffc013"/><path d="M2 2h10a2 2 0 0 1 1.4 3.5L4 14a2 2 0 0 1-1.4-3.5L9 5H2ZM2 6h4L2 9.5ZM6 14l3.4-3H14v3Z"/>\n' +
  '</svg>\n'

/**
 * `rounded`: a rounded tile on a transparent ground, for places that show the icon as it is.
 * `full`: the whole square in the tile's colour, for Apple's own rounding.
 * `maskable`: the whole square with the Z inside the mask's safe zone.
 */
type Shape = 'rounded' | 'full' | 'maskable'

/** The icon above 32 px, as SVG. */
function dobraSvg(shape: Shape): string {
  const corner = shape === 'rounded' ? ` rx="${ROUND.toFixed(2)}"` : ''
  const place =
    shape === 'maskable'
      ? `translate(26 26) scale(${String(MASKABLE_SCALE)}) translate(-26 -26) ${MARK_AT}`
      : MARK_AT
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${String(SIDE)} ${String(SIDE)}" fill="${INK}">` +
    `<rect width="${String(SIDE)}" height="${String(SIDE)}"${corner} fill="${TILE}"/>` +
    `<g transform="${place}">${MARK.map((d) => `<path d="${d}"/>`).join('')}</g></svg>`
  )
}

interface Icon {
  /** Path from the repository's root. */
  file: string
  size: number
  svg: string
}

/** The layers of the Windows icon (src-tauri/icons/icon.ico), the sizes `tauri icon` gives it. */
const ICO_LAYERS = [16, 24, 32, 48, 64, 256]

/** The drawing for a size: the 16 px one up to 32 px, the 38 grid from there on. */
const desktopSvg = (size: number): string => (size <= 32 ? FAVICON_SVG : dobraSvg('rounded'))

const ICONS: Icon[] = [
  { file: 'public/icons/favicon-16.png', size: 16, svg: FAVICON_SVG },
  { file: 'public/icons/favicon-32.png', size: 32, svg: FAVICON_SVG },
  { file: 'public/icons/icon-192.png', size: 192, svg: dobraSvg('rounded') },
  { file: 'public/icons/icon-512.png', size: 512, svg: dobraSvg('rounded') },
  { file: 'public/icons/maskable-192.png', size: 192, svg: dobraSvg('maskable') },
  { file: 'public/icons/maskable-512.png', size: 512, svg: dobraSvg('maskable') },
  { file: 'public/icons/apple-touch-icon.png', size: 180, svg: dobraSvg('full') },
  { file: 'src-tauri/icons/icon.png', size: 1024, svg: dobraSvg('rounded') },
  { file: 'src-tauri/icons/32x32.png', size: 32, svg: desktopSvg(32) },
  { file: 'src-tauri/icons/128x128.png', size: 128, svg: desktopSvg(128) },
  { file: 'src-tauri/icons/128x128@2x.png', size: 256, svg: desktopSvg(256) },
]

const root = new URL('..', import.meta.url)
const at = (file: string): string => fileURLToPath(new URL(file, root))

/** Renders the icon to a PNG at `size`, transparent where the tile is not. */
async function renderIcon(
  svg: string,
  size: number,
  browser: Awaited<ReturnType<typeof chromium.launch>>,
): Promise<Buffer> {
  const tab = await browser.newPage({
    viewport: { width: size, height: size },
    deviceScaleFactor: 1,
  })
  await tab.setContent(
    `<!doctype html><html><head><style>html, body { margin: 0; background: transparent; }
svg { display: block; width: ${String(size)}px; height: ${String(size)}px; }</style></head><body>${svg}</body></html>`,
  )
  const png = await tab.locator('svg').screenshot({ omitBackground: true })
  await tab.close()
  return png
}

/**
 * An .ico file holding PNG images, one per size (the form Windows Vista and later read, and the
 * one `tauri icon` writes): a 6-byte header, a 16-byte entry per image, then the images.
 */
function icoFile(layers: { size: number; png: Buffer }[]): Buffer {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(layers.length, 4)
  let offset = 6 + 16 * layers.length
  const entries = layers.map(({ size, png }) => {
    const entry = Buffer.alloc(16)
    entry.writeUInt8(size >= 256 ? 0 : size, 0)
    entry.writeUInt8(size >= 256 ? 0 : size, 1)
    entry.writeUInt16LE(1, 4)
    entry.writeUInt16LE(32, 6)
    entry.writeUInt32LE(png.length, 8)
    entry.writeUInt32LE(offset, 12)
    offset += png.length
    return entry
  })
  return Buffer.concat([header, ...entries, ...layers.map(({ png }) => png)])
}

mkdirSync(at('public/icons/'), { recursive: true })
writeFileSync(at('public/icons/favicon.svg'), FAVICON_SVG)
const browser = await chromium.launch()
try {
  for (const icon of ICONS) {
    writeFileSync(at(icon.file), await renderIcon(icon.svg, icon.size, browser))
  }
  const layers = []
  for (const size of ICO_LAYERS) {
    layers.push({ size, png: await renderIcon(desktopSvg(size), size, browser) })
  }
  writeFileSync(at('src-tauri/icons/icon.ico'), icoFile(layers))
} finally {
  await browser.close()
}
console.log('icons written to public/icons/ and src-tauri/icons/')
