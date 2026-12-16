import { afterAll, describe, expect, it } from 'vitest'
import frameSource from './frame.ts?sandbox-script'
import { pluginFrameContentPolicy } from './frame-policy'
import { launchPlugin } from './host'
import { probeIsolation } from './probe'

// The web build creates a plugin's frame inside plugin-host.html, a document of the app's origin
// whose policy is the plugin frame's (the frame, built in place, inherits it; build/web-shell.ts).
// The browser tests have no build: here the host is that same document, served from a blob: URL of
// this page's origin, with the frame script's hash. Inside it the frame must start, its worker and
// main.js must load from blob: URLs, eval must stay refused, and the probe must pass.

async function hash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return `sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}`
}

const urls: string[] = []

afterAll(() => {
  for (const url of urls) URL.revokeObjectURL(url)
})

async function hostDocument(): Promise<string> {
  const policy = pluginFrameContentPolicy(`'${await hash(frameSource)}'`)
  const html =
    '<!doctype html><html><head><meta charset="utf-8">' +
    `<meta http-equiv="Content-Security-Policy" content="${policy}">` +
    '<title>Plugins</title></head><body></body></html>'
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }))
  urls.push(url)
  return url
}

describe('a plugin frame inside the host document, as in the web build', () => {
  it('passes the isolation probe', { timeout: 90_000 }, async () => {
    const tag = `hosted-${crypto.randomUUID()}`
    const result = await probeIsolation({
      host: await hostDocument(),
      target: `${location.origin}/__probe/${tag}`,
    })
    expect(result.failed).toEqual([])
  })

  it('runs a plugin, which cannot eval there either', { timeout: 30_000 }, async () => {
    const notes: string[] = []
    const plugin = launchPlugin(
      {
        id: 'teste',
        manifest: { id: 'teste', name: 'Teste', version: '1.0.0', apiVersion: 1, permissions: {} },
        code: `
          let evaluated = 'allowed'
          try { eval('1') } catch { evaluated = 'refused' }
          iztu.ui.notify('eval ' + evaluated)
        `,
        broker: {
          'ui.notify': ({ text }) => {
            notes.push(text)
            return null
          },
        },
      },
      { frame: { host: await hostDocument() } },
    )
    const end = performance.now() + 20_000
    while (notes.length === 0 && performance.now() < end) {
      await new Promise((resolve) => setTimeout(resolve, 25))
    }
    expect(plugin.status.state).toBe('running')
    expect(notes).toEqual(['eval refused'])
    plugin.stop()
  })
})
