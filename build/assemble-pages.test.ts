import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { assemblePages } from './assemble-pages.ts'

let work = ''

function write(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}

const APP_MANIFEST = JSON.stringify({
  id: './',
  name: 'Iztu',
  start_url: './',
  scope: './',
  display: 'standalone',
  icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
})

function makeApp(): string {
  const app = join(work, 'dist')
  write(join(app, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"></head></html>')
  write(join(app, 'sw.js'), '/* the app worker */')
  write(join(app, 'manifest.webmanifest'), APP_MANIFEST)
  write(join(app, 'assets', 'index-a.js'), 'app()')
  return app
}

function makeSite(extra: Record<string, string> = {}): string {
  const site = join(work, 'site-dist')
  const page = (title: string) =>
    `<!doctype html><html lang="pt-BR"><head>\n<meta charset="utf-8">\n<title>${title}</title></head><body></body></html>`
  write(join(site, 'index.html'), page('Início'))
  write(join(site, '404.html'), page('Não encontrada'))
  write(join(site, 'precos', 'index.html'), page('Preços'))
  write(join(site, 'icons', 'icon.svg'), '<svg/>')
  for (const [path, text] of Object.entries(extra)) write(join(site, path), text)
  return site
}

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), 'pages-'))
})

afterEach(() => {
  rmSync(work, { recursive: true, force: true })
})

describe('assembling the published folder', () => {
  it('puts the site at the root and the app in app/, both as they were built', () => {
    const app = makeApp()
    const site = makeSite()
    const out = join(work, 'out')
    assemblePages({ app, site, out })

    expect(readFileSync(join(out, 'app', 'assets', 'index-a.js'), 'utf8')).toBe('app()')
    expect(readFileSync(join(out, 'app', 'sw.js'), 'utf8')).toBe('/* the app worker */')
    expect(readFileSync(join(out, 'app', 'manifest.webmanifest'), 'utf8')).toBe(APP_MANIFEST)
    expect(readFileSync(join(out, 'icons', 'icon.svg'), 'utf8')).toBe('<svg/>')
    for (const page of ['index.html', '404.html', join('precos', 'index.html')]) {
      expect(readFileSync(join(out, page), 'utf8'), page).toBe(
        readFileSync(join(site, page), 'utf8'),
      )
    }
    expect(readFileSync(join(out, 'app', 'index.html'), 'utf8')).toBe(
      readFileSync(join(app, 'index.html'), 'utf8'),
    )
    // Nothing of the app's at the site's root: no worker there, no manifest.
    expect(readdirSync(out).sort()).toEqual(
      ['.study-dom-pages', '404.html', 'app', 'icons', 'index.html', 'precos'].sort(),
    )
  })

  it('fails loudly, and writes nothing, when the site was not built', () => {
    const out = join(work, 'out')
    expect(() => {
      assemblePages({ app: makeApp(), site: join(work, 'nowhere'), out })
    }).toThrow(/index\.html is missing\. Build the site first/u)
    const site = makeSite()
    rmSync(join(site, '404.html'))
    expect(() => {
      assemblePages({ app: makeApp(), site, out })
    }).toThrow(/404\.html is missing/u)
    expect(() => readdirSync(out)).toThrow()
  })

  it('fails when the app was not built', () => {
    expect(() => {
      assemblePages({ app: join(work, 'dist'), site: makeSite(), out: join(work, 'out') })
    }).toThrow(/Build the app first/u)
  })

  it("refuses a site that has, at its root, the app's folder or the assembly's marker", () => {
    for (const name of ['app/index.html', '.study-dom-pages']) {
      rmSync(join(work, 'site-dist'), { recursive: true, force: true })
      const site = makeSite({ [name]: 'x' })
      expect(() => {
        assemblePages({ app: makeApp(), site, out: join(work, 'out') })
      }, name).toThrow(/which the assembly writes itself/u)
    }
  })

  it('empties only an output folder it made itself', () => {
    const app = makeApp()
    const site = makeSite()
    const out = join(work, 'out')
    write(join(out, 'keep.txt'), 'someone else’s')
    expect(() => {
      assemblePages({ app, site, out })
    }).toThrow(/was not made by this script/u)
    expect(readFileSync(join(out, 'keep.txt'), 'utf8')).toBe('someone else’s')

    rmSync(out, { recursive: true })
    assemblePages({ app, site, out })
    write(join(out, 'stale.txt'), 'from the last run')
    assemblePages({ app, site, out })
    expect(readdirSync(out)).not.toContain('stale.txt')
  })

  it('refuses an output folder that overlaps an input', () => {
    const app = makeApp()
    const site = makeSite()
    expect(() => {
      assemblePages({ app, site, out: site })
    }).toThrow(/overlaps/u)
    expect(() => {
      assemblePages({ app, site, out: join(app, 'pages') })
    }).toThrow(/overlaps/u)
    expect(() => {
      assemblePages({ app, site, out: work })
    }).toThrow(/overlaps/u)
    expect(() => {
      assemblePages({ app, site, out: dirname(dirname(import.meta.dirname)) })
    }).toThrow(/contains the repository/u)
  })
})
