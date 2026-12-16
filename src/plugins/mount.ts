import frameSource from './frame.ts?sandbox-script'
import frameFile from 'virtual:plugin-frame-file'
import hostFile from 'virtual:plugin-host-file'
import { PLUGIN_HOSTED_ATTRIBUTE } from './channel'
import { pluginFrameContentPolicy } from './frame-policy'
import { PLUGIN_LIMITS } from './limits'
import { watchSilence } from './liveness'

// Mounts a plugin's frame the way the code runner mounts its own (src/runner/client.ts): hidden,
// sandboxed to scripts only (an opaque origin), under a policy without network or eval, and talked
// to over a MessageChannel whose far end the frame takes once, from the page only. Where the frame
// is built in place it inherits the policy of the document it sits in, so in the web build, whose
// page has a stricter policy of its own, it is created inside plugin-host.html (same origin, no
// script, the frame's policy); the desktop build serves it as a file (plugin-frame.html).

/** Only scripts: no same origin, forms, popups, navigation of the app or downloads. */
export const PLUGIN_FRAME_SANDBOX = 'allow-scripts'

export interface FrameOptions {
  /** Where the hidden frame goes; document.body by default. */
  container?: HTMLElement
  /**
   * For the probe's own tests only: another sandbox (null for none) and a frame without its
   * policy, to show the probe notices a frame that is not isolated.
   */
  sandbox?: string | null
  policy?: boolean
  /**
   * For tests only: the address of a host document to create the frame in, as the web build does
   * with plugin-host.html (the browser tests have no build of their own).
   */
  host?: string
}

export interface MountedFrame {
  port: MessagePort
  remove(): void
}

function randomNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function frameDocument(nonce: string, hosted: boolean, policy: boolean): string {
  const meta = policy
    ? `<meta http-equiv="Content-Security-Policy" content="${pluginFrameContentPolicy(`'nonce-${nonce}'`)}">`
    : ''
  return (
    `<!doctype html><html${hosted ? ` ${PLUGIN_HOSTED_ATTRIBUTE}` : ''}><head><meta charset="utf-8">` +
    `${meta}<script nonce="${nonce}">${frameSource}</script></head><body></body></html>`
  )
}

function hide(frame: HTMLIFrameElement, title: string): void {
  frame.setAttribute('aria-hidden', 'true')
  frame.tabIndex = -1
  frame.title = title
  frame.hidden = true
}

export function mountFrame(options: FrameOptions & { title: string }): Promise<MountedFrame> {
  const container = options.container ?? document.body
  const sandbox = options.sandbox === undefined ? PLUGIN_FRAME_SANDBOX : options.sandbox
  const policy = options.policy ?? true
  const hostUrl =
    options.host ?? (hostFile === null ? null : new URL(hostFile, document.baseURI).href)
  const channel = new MessageChannel()
  let outer: HTMLIFrameElement | null = null
  let done = false
  const remove = () => {
    done = true
    channel.port1.onmessage = null
    channel.port1.close()
    outer?.remove()
    outer = null
  }
  return new Promise<MountedFrame>((resolve, reject) => {
    const fail = (reason: string) => {
      if (done) return
      deadline.stop()
      remove()
      reject(new Error(reason))
    }
    const deadline = watchSilence(PLUGIN_LIMITS.connectMs, () => {
      fail('the plugin frame did not start')
    })
    channel.port1.onmessage = (event: MessageEvent) => {
      const data = event.data as { kind?: unknown } | null
      if (done || data?.kind !== 'ready') {
        fail('the plugin frame sent something before it was ready')
        return
      }
      deadline.stop()
      channel.port1.onmessage = null
      resolve({ port: channel.port1, remove })
    }
    const openFrame = (frame: HTMLIFrameElement, parent: HTMLElement, hosted: boolean) => {
      if (sandbox !== null) frame.setAttribute('sandbox', sandbox)
      hide(frame, options.title)
      frame.referrerPolicy = 'no-referrer'
      if (frameFile === null) frame.srcdoc = frameDocument(randomNonce(), hosted, policy)
      else frame.src = frameFile
      frame.addEventListener(
        'load',
        () => {
          frame.contentWindow?.postMessage({ kind: 'connect' }, '*', [channel.port2])
        },
        { once: true },
      )
      parent.append(frame)
    }
    if (hostUrl === null) {
      const frame = document.createElement('iframe')
      outer = frame
      openFrame(frame, container, false)
      return
    }
    const host = document.createElement('iframe')
    outer = host
    hide(host, options.title)
    host.src = hostUrl
    host.addEventListener(
      'load',
      () => {
        if (done) return
        // Created by the host document, so that it is the document the frame inherits from.
        const place = host.contentDocument
        const body: HTMLElement | null = place?.body ?? null
        if (place === null || body === null) {
          fail('the plugin host document did not load')
          return
        }
        openFrame(place.createElement('iframe'), body, true)
      },
      { once: true },
    )
    container.append(host)
  })
}
