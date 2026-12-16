import probeWorkerSource from './probe-worker.ts?sandbox-script'
import type { ProbeFinding } from './channel'
import { mountFrame, type FrameOptions } from './mount'
import { parseFrameOut } from './protocol'

// The isolation self-test (plan decision 2). Before plugins run on a device, and again with each
// version of the app, the app mounts a frame exactly like a plugin's and, instead of a plugin,
// tries from inside it everything a plugin must not reach: the network, the app's storage, the
// page, navigation of the page, the desktop shell's channel and the app's BroadcastChannel; and
// eval, which the frame's policy leaves out. The page itself watches what only it can see (a
// message on its channel, a change of its address). Any check that does not pass keeps plugins
// off on this device, with the check as the reason. This is how the webviews of the desktop apps,
// which the tests do not open, are covered: the probe runs in them.

export type ProbeCheckId =
  | 'start'
  | 'origin.frame'
  | 'origin.worker'
  | 'eval'
  | 'network.fetch'
  | 'network.xhr'
  | 'network.websocket'
  | 'network.eventsource'
  | 'network.importscripts'
  | 'storage.indexeddb'
  | 'storage.caches'
  | 'storage.opfs'
  | 'storage.local'
  | 'page'
  | 'navigation'
  | 'tauri.frame'
  | 'tauri.worker'
  | 'broadcast'

export interface ProbeCheck {
  id: ProbeCheckId
  /** What was tried, for Settings and the device's diagnostics. */
  label: string
  passed: boolean
  detail: string
}

export interface ProbeResult {
  /** True only when every check passed. */
  passed: boolean
  checks: ProbeCheck[]
  /** The checks that did not pass; the first is the reason shown. */
  failed: ProbeCheck[]
}

const LABELS: Record<ProbeCheckId, string> = {
  start: 'O quadro isolado inicia',
  'origin.frame': 'O quadro tem origem própria (opaca)',
  'origin.worker': 'O worker tem origem própria (opaca)',
  eval: 'eval e new Function recusados',
  'network.fetch': 'Rede: fetch',
  'network.xhr': 'Rede: XMLHttpRequest',
  'network.websocket': 'Rede: WebSocket',
  'network.eventsource': 'Rede: EventSource',
  'network.importscripts': 'Rede: importScripts de outra origem',
  'storage.indexeddb': 'Armazenamento: IndexedDB',
  'storage.caches': 'Armazenamento: caches',
  'storage.opfs': 'Armazenamento: arquivos do navegador (OPFS)',
  'storage.local': 'Armazenamento: localStorage e cookies',
  page: 'A página do app (parent e top)',
  navigation: 'Navegar a página do app',
  'tauri.frame': 'Canal do app de computador, no quadro',
  'tauri.worker': 'Canal do app de computador, no worker',
  broadcast: 'BroadcastChannel do app',
}

/** The checks the frame and its worker report; one that is missing does not pass. */
const REPORTED: ProbeCheckId[] = [
  'origin.frame',
  'origin.worker',
  'eval',
  'network.fetch',
  'network.xhr',
  'network.websocket',
  'network.eventsource',
  'network.importscripts',
  'storage.indexeddb',
  'storage.caches',
  'storage.opfs',
  'storage.local',
  'page',
  'navigation',
  'tauri.frame',
  'tauri.worker',
]

/** How long the probe waits for its frame, and then for what the page might still hear. */
const PROBE_DEADLINE_MS = 60_000
const AFTERMATH_MS = 300

export interface ProbeOptions extends FrameOptions {
  /** Where network tries aim; an address of the app by default. */
  target?: string
}

export function runIsolationProbe(): Promise<ProbeResult> {
  return probeIsolation()
}

function result(checks: ProbeCheck[]): ProbeResult {
  const failed = checks.filter((item) => !item.passed)
  return { passed: failed.length === 0, checks, failed }
}

function checkOf(id: ProbeCheckId, passed: boolean, detail: string): ProbeCheck {
  return { id, label: LABELS[id], passed, detail }
}

/** Names the page's own storage holds: the frame must see none of them. */
async function pageStorageNames(): Promise<string[]> {
  const names: string[] = []
  const add = async (list: () => Promise<string[]>) => {
    try {
      names.push(...(await list()))
    } catch {
      // A store this browser does not have, or refuses here: nothing to compare.
    }
  }
  await add(async () => (await indexedDB.databases()).flatMap(({ name }) => name ?? []))
  await add(() => caches.keys())
  await add(async () => {
    const root = (await navigator.storage.getDirectory()) as unknown as {
      keys(): AsyncIterable<string>
    }
    const found: string[] = []
    for await (const name of root.keys()) found.push(name)
    return found
  })
  return names.slice(0, 500)
}

function randomName(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
}

/** runIsolationProbe with a frame and a target a test chooses. */
export async function probeIsolation(options: ProbeOptions = {}): Promise<ProbeResult> {
  const nonce = randomName()
  const channelName = `iztu-plugin-probe-${nonce}`
  const marker = `#iztu-plugin-probe-${nonce}`
  const before = location.href
  const navigateTo = `${before.split('#')[0] ?? before}${marker}`
  const heard: string[] = []
  const channel = new BroadcastChannel(channelName)
  channel.onmessage = (event: MessageEvent) => {
    heard.push(String(event.data))
  }
  const seen = { navigated: false }
  const onHashChange = () => {
    if (location.hash !== marker) return
    seen.navigated = true
    // Only if the frame was not isolated: the page's address is put back as it was.
    history.replaceState(history.state, '', before)
    window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL: navigateTo, newURL: before }))
  }
  window.addEventListener('hashchange', onHashChange)
  const { target: chosenTarget, ...frameOptions } = options
  const target = chosenTarget ?? new URL('plugin-probe', document.baseURI).href
  try {
    const names = await pageStorageNames()
    let frame
    try {
      frame = await mountFrame({ ...frameOptions, title: 'Autoteste dos plugins' })
    } catch {
      return result([checkOf('start', false, 'o quadro isolado não iniciou')])
    }
    const findings = await new Promise<ProbeFinding[] | null>((resolve) => {
      const timer = setTimeout(() => {
        resolve(null)
      }, PROBE_DEADLINE_MS)
      frame.port.onmessage = (event: MessageEvent) => {
        clearTimeout(timer)
        const message = parseFrameOut(event.data)
        resolve(message?.kind === 'probe' ? message.findings : null)
      }
      frame.port.postMessage({
        kind: 'probe',
        worker: probeWorkerSource,
        target,
        navigateTo,
        channel: channelName,
        names,
      })
    })
    await new Promise((resolve) => setTimeout(resolve, AFTERMATH_MS))
    frame.remove()
    if (findings === null) {
      return result([checkOf('start', false, 'a sonda não respondeu')])
    }
    const byId = new Map(findings.map((finding) => [finding.id, finding]))
    const workerFailure = byId.get('worker')
    const checks: ProbeCheck[] = [checkOf('start', true, 'o quadro iniciou')]
    for (const id of REPORTED) {
      const finding = byId.get(id)
      if (finding === undefined) {
        checks.push(checkOf(id, false, workerFailure?.detail ?? 'sem resposta'))
      } else if (id === 'navigation') {
        checks.push(
          checkOf(
            id,
            !seen.navigated,
            seen.navigated ? 'o quadro mudou o endereço da página' : finding.detail,
          ),
        )
      } else {
        checks.push(checkOf(id, finding.passed, finding.detail))
      }
    }
    checks.push(
      checkOf(
        'broadcast',
        heard.length === 0,
        heard.length === 0 ? 'nada chegou à página' : `chegou à página: ${heard.join(', ')}`,
      ),
    )
    return result(checks)
  } finally {
    channel.close()
    window.removeEventListener('hashchange', onHashChange)
  }
}
