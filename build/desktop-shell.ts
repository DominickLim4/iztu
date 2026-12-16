import type { Plugin } from 'vite'
import { desktopContentPolicy } from '../src/platform/tauri/content-policy.ts'
import { pluginFrameContentPolicy } from '../src/plugins/frame-policy.ts'
import { frameContentPolicy } from '../src/runner/frame-policy.ts'
import { inlineScripts, sha256, withZodWithoutEval, writePolicy } from './page-policy.ts'
import {
  DESKTOP_MODE,
  PLUGIN_FRAME_FILE,
  RUNNER_FRAME_FILE,
  bundleSandboxScript,
  pluginFrameEntry,
  runnerFrameEntry,
} from './sandbox-scripts.ts'

// The build for the computer (`vite --mode desktop`, run by the desktop shell): served from the
// shell's own origin at '/', into dist-desktop/, without the service worker and the web manifest,
// with a content policy written into the page. The code runner's frame is a file of its own
// (runner-frame.html) with its own policy, so the window's policy needs neither eval nor scripts
// from blob: URLs, which only the language runtimes in that frame use. A plugin's frame is a file
// too (plugin-frame.html), with a plugin frame's policy (no network, no eval).

export { DESKTOP_MODE }

/** The runner frame as a document: its policy allows its one script by hash, and no network. */
export function runnerFrameDocument(script: string): string {
  const policy = frameContentPolicy(`'${sha256(script)}'`)
  return (
    '<!doctype html><html><head><meta charset="utf-8">' +
    `<meta http-equiv="Content-Security-Policy" content="${policy}">` +
    `<script>${script}</script></head><body></body></html>`
  )
}

/** A plugin's frame as a document: its policy allows its one script by hash; no network, no eval. */
export function pluginFrameDocument(script: string): string {
  const policy = pluginFrameContentPolicy(`'${sha256(script)}'`)
  return (
    '<!doctype html><html><head><meta charset="utf-8">' +
    `<meta http-equiv="Content-Security-Policy" content="${policy}">` +
    `<script>${script}</script></head><body></body></html>`
  )
}

export function desktopShell(): Plugin {
  let production = false
  let frameScripts = new Map<string, Promise<string>>()
  const script = (entry: string): Promise<string> => {
    let found = frameScripts.get(entry)
    if (found === undefined) {
      found = bundleSandboxScript(entry, production).then(({ code }) => code)
      frameScripts.set(entry, found)
    }
    return found
  }
  /** The frame files this build serves, by path, with how each is made. */
  const frameFiles = new Map<string, () => Promise<string>>([
    [RUNNER_FRAME_FILE, async () => runnerFrameDocument(await script(runnerFrameEntry))],
    [PLUGIN_FRAME_FILE, async () => pluginFrameDocument(await script(pluginFrameEntry))],
  ])

  return {
    name: 'study-dom-desktop-shell',
    apply: (_config, env) => env.mode === DESKTOP_MODE,
    config: () => ({
      base: '/',
      build: { outDir: 'dist-desktop', emptyOutDir: true },
      // The shell's own build (src-tauri/target) is no page source, and is locked while it builds.
      server: { watch: { ignored: ['**/src-tauri/**'] } },
    }),
    configResolved(config) {
      production = config.command === 'build'
    },
    // In development the frame script changes as its files are edited: bundle it again.
    handleHotUpdate() {
      if (!production) frameScripts = new Map()
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const make = frameFiles.get(request.url?.split('?')[0] ?? '')
        if (make === undefined) {
          next()
          return
        }
        make().then(
          (document) => {
            response.setHeader('Content-Type', 'text/html; charset=utf-8')
            response.end(document)
          },
          (error: unknown) => {
            next(error)
          },
        )
      })
    },
    transformIndexHtml: {
      order: 'post',
      handler(source, context) {
        const html = withZodWithoutEval(source)
        const port = context.server?.config.server.port
        const policy = desktopContentPolicy({
          scripts: inlineScripts(html).map(sha256),
          ...(context.server === undefined ? {} : { devServer: `localhost:${String(port)}` }),
        })
        return writePolicy(html.replace(/\s*<link rel="manifest"[^>]*>/u, ''), policy)
      },
    },
    async generateBundle() {
      for (const [path, make] of frameFiles) {
        this.emitFile({ type: 'asset', fileName: path.slice(1), source: await make() })
      }
    },
  }
}
