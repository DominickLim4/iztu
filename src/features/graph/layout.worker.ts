// The layout worker of the graph: the force layout runs here, never on the page, so a large vault
// never holds the page up. See ./layout-engine.
import { createLayoutEngine } from './layout-engine'
import type { LayoutRequest } from './layout-protocol'

const scope = globalThis as unknown as {
  postMessage(message: unknown, transfer: Transferable[]): void
  addEventListener(type: 'message', listener: (event: MessageEvent<LayoutRequest>) => void): void
}

const channel = new MessageChannel()
const queue: (() => void)[] = []
channel.port1.onmessage = () => {
  queue.shift()?.()
}

const engine = createLayoutEngine({
  post: (frame, transfer) => {
    scope.postMessage(frame, transfer)
  },
  // A message to itself runs after the messages already waiting (a drag), with no timer clamp.
  later: (work) => {
    queue.push(work)
    channel.port2.postMessage(null)
  },
  now: () => performance.now(),
})

scope.addEventListener('message', (event) => {
  engine.handle(event.data)
})
