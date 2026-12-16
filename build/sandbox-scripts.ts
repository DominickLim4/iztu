import { join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, type Plugin } from 'vite'

const src = join(fileURLToPath(new URL('..', import.meta.url)), 'src')

/** The build for the computer (`vite --mode desktop`); see desktop-shell.ts. */
export const DESKTOP_MODE = 'desktop'

/** Where the desktop build serves the code runner's frame, a file with a policy of its own. */
export const RUNNER_FRAME_FILE = '/runner-frame.html'

/**
 * The web build's document the code runner's frame is created in, beside index.html: it carries
 * the frame's policy, which the frame (built in place) inherits from it. See web-shell.ts.
 */
export const RUNNER_HOST_FILE = 'runner-host.html'

/** Where the desktop build serves a plugin's frame, a file with a policy of its own. */
export const PLUGIN_FRAME_FILE = '/plugin-frame.html'

/**
 * The web build's document a plugin's frame is created in, beside index.html: it carries the
 * plugin frame's policy (no eval), which the frame, built in place, inherits. See web-shell.ts.
 */
export const PLUGIN_HOST_FILE = 'plugin-host.html'

/** The web app's production build, whose page has a content policy (see web-shell.ts). */
export const isWebBuild = (env: { command: string; mode: string }): boolean =>
  env.command === 'build' && env.mode !== DESKTOP_MODE

/** The code runner's frame script. */
export const runnerFrameEntry = join(src, 'runner', 'frame.ts').split(sep).join('/')

/** A plugin's frame script. */
export const pluginFrameEntry = join(src, 'plugins', 'frame.ts').split(sep).join('/')

export interface SandboxScript {
  code: string
  /** The files it was bundled from, to watch in development. */
  moduleIds: string[]
}

/**
 * Bundles `entry` on its own, dependencies included, as the text of one classic script. The same
 * entry and the same `production` always give the same text: the desktop build hashes it.
 */
export async function bundleSandboxScript(
  entry: string,
  production: boolean,
): Promise<SandboxScript> {
  const result = await build({
    configFile: false,
    logLevel: 'warn',
    publicDir: false,
    resolve: { alias: { '@': src } },
    build: {
      write: false,
      minify: production,
      sourcemap: false,
      reportCompressedSize: false,
      lib: { entry, formats: ['iife'], name: 'sandbox' },
      rolldownOptions: {
        // Node-only branches of Pyodide's loader; never taken in a browser.
        external: [/^node:/u, 'ws'],
      },
    },
  })
  const outputs = (Array.isArray(result) ? result : [result]) as {
    output: { type: string; code?: string; moduleIds?: string[] }[]
  }[]
  const chunks = outputs.flatMap((output) => output.output).filter((item) => item.type === 'chunk')
  const chunk = chunks[0]
  if (chunks.length !== 1 || chunk?.code === undefined) {
    throw new Error(`${entry} must bundle into exactly one script`)
  }
  // The frame's script is placed inside a <script> element of its document.
  if (/<\/script|<!--/iu.test(chunk.code)) {
    throw new Error(`${entry} contains text that would end its <script> element`)
  }
  return { code: chunk.code, moduleIds: chunk.moduleIds ?? [] }
}

/**
 * `import source from './x.ts?sandbox-script'` gives the module bundled on its own, dependencies
 * included, as the text of one classic script. The code runner's sandbox has an opaque origin and
 * no network, so it cannot load scripts from the app: the page hands it these texts instead. The
 * same bundling runs in the dev server, the tests and the build.
 */
export function sandboxScripts(): Plugin {
  const suffix = '?sandbox-script'
  const prefix = '\0sandbox-script:'
  const frameFileId = 'virtual:runner-frame-file'
  const hostFileId = 'virtual:runner-host-file'
  const pluginFrameFileId = 'virtual:plugin-frame-file'
  const pluginHostFileId = 'virtual:plugin-host-file'
  let production = false
  /** What each virtual module says: a file of the build, or null. */
  const files = new Map<string, string | null>()
  return {
    name: 'study-dom-sandbox-scripts',
    enforce: 'pre',
    configResolved(config) {
      production = config.command === 'build'
      const desktop = config.mode === DESKTOP_MODE
      const web = isWebBuild(config)
      files.set(frameFileId, desktop ? RUNNER_FRAME_FILE : null)
      files.set(hostFileId, web ? RUNNER_HOST_FILE : null)
      files.set(pluginFrameFileId, desktop ? PLUGIN_FRAME_FILE : null)
      files.set(pluginHostFileId, web ? PLUGIN_HOST_FILE : null)
    },
    async resolveId(source, importer) {
      if (files.has(source)) return `\0${source}`
      if (!source.endsWith(suffix)) return null
      const resolved = await this.resolve(source.slice(0, -suffix.length), importer, {
        skipSelf: true,
      })
      return resolved === null ? null : prefix + resolved.id
    },
    async load(id) {
      if (id.startsWith('\0') && files.has(id.slice(1))) {
        return `export default ${JSON.stringify(files.get(id.slice(1)))}`
      }
      if (!id.startsWith(prefix)) return null
      const entry = id.slice(prefix.length)
      let script: SandboxScript
      try {
        script = await bundleSandboxScript(entry, production)
      } catch (error) {
        this.error(error instanceof Error ? error.message : String(error))
      }
      for (const moduleId of script.moduleIds) {
        if (!moduleId.startsWith('\0')) this.addWatchFile(moduleId)
      }
      return `export default ${JSON.stringify(script.code)}`
    },
  }
}
