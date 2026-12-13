import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { APP_FOLDER } from './pages.ts'

// Writes the folder GitHub Pages publishes: the site (site/dist, built on its own) at the root and
// the app (dist/) in app/. Nothing else is added: the site has no service worker, and the app's
// worker, manifest and pages are its own build's, unchanged.
//
// npm run assemble:pages -- [--app dist] [--site site/dist] [--out pages-dist]

const root = fileURLToPath(new URL('..', import.meta.url))

/** Written into the output folder: the proof that emptying it on the next run is safe. */
const MARKER = '.study-dom-pages'

/** Names at the site's root that the assembly writes itself. */
const ROOT_PIECES = [APP_FOLDER, MARKER]

function requireFile(dir: string, name: string, hint: string): void {
  if (!existsSync(join(dir, name))) throw new Error(`pages: ${join(dir, name)} is missing. ${hint}`)
}

/** Empties the output folder, but only one this script made (it holds the marker) or a new one. */
function prepareOut(out: string, inputs: string[]): void {
  for (const input of inputs) {
    if (out === input || input.startsWith(out + sep) || out.startsWith(input + sep)) {
      throw new Error(`pages: the output folder ${out} overlaps ${input}`)
    }
  }
  // Inside the repository is fine (pages-dist/); the repository itself or a folder above it is not.
  if (out === root || root.startsWith(out + sep)) {
    throw new Error(`pages: the output folder ${out} contains the repository`)
  }
  if (existsSync(out)) {
    const entries = readdirSync(out)
    if (entries.length > 0 && !entries.includes(MARKER)) {
      throw new Error(`pages: ${out} exists and was not made by this script; not emptying it`)
    }
    rmSync(out, { recursive: true, force: true })
  }
  mkdirSync(out, { recursive: true })
}

export interface AssembleOptions {
  /** The app's build (npm run build). */
  app: string
  /** The site's build (site/dist). */
  site: string
  out: string
}

export function assemblePages(options: AssembleOptions): void {
  const app = resolve(options.app)
  const site = resolve(options.site)
  const out = resolve(options.out)
  // The app's web build: its page, its service worker and its manifest (the desktop build has no
  // worker).
  const appHint = 'Build the app first: npm run build.'
  requireFile(app, 'index.html', appHint)
  requireFile(app, 'sw.js', appHint)
  requireFile(app, 'manifest.webmanifest', appHint)
  // Without the site the root would be empty; GitHub Pages answers a missing address with 404.html.
  const siteHint = 'Build the site first: cd site && npm ci && npm run build.'
  requireFile(site, 'index.html', siteHint)
  requireFile(site, '404.html', siteHint)
  const taken = readdirSync(site).filter((name) => ROOT_PIECES.includes(name))
  if (taken.length > 0) {
    throw new Error(
      `pages: the site has ${taken.join(', ')} at its root, which the assembly writes itself`,
    )
  }

  prepareOut(out, [app, site])
  cpSync(site, out, { recursive: true })
  cpSync(app, join(out, APP_FOLDER), { recursive: true })
  writeFileSync(join(out, MARKER), 'Made by build/assemble-pages.ts; emptied on each run.\n')
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      app: { type: 'string', default: 'dist' },
      site: { type: 'string', default: join('site', 'dist') },
      out: { type: 'string', default: 'pages-dist' },
    },
  })
  assemblePages({ app: values.app, site: values.site, out: values.out })
  console.log(`pages: ${values.out} — site at the root, app in ${APP_FOLDER}/`)
}
