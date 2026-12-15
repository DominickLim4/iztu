import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { LocalStore } from '@/platform/types'
import { createLayoutEngine } from './layout-engine'
import type { LayoutFrame, LayoutRequest } from './layout-protocol'
import type { GraphModel } from './model'
import {
  keepLayout,
  readLayout,
  startingHeat,
  startingPlaces,
  type KeptLayout,
  type LayoutScope,
} from './positions'

// The layout of a graph on the page: it starts from the places kept on this device, sends the
// work to the layout worker, hands each frame to whoever draws it (never through React's state:
// a frame is drawn, not rendered), and keeps the places once the layout settles.

/** What the page holds of the worker: requests in, frames out. */
interface LayoutChannel {
  send(request: LayoutRequest): void
  close(): void
}

function openChannel(onFrame: (frame: LayoutFrame) => void): LayoutChannel {
  if (typeof Worker === 'function') {
    const worker = new Worker(new URL('./layout.worker.ts', import.meta.url), {
      type: 'module',
      name: 'graph-layout',
    })
    worker.addEventListener('message', (event: MessageEvent<LayoutFrame>) => {
      onFrame(event.data)
    })
    return {
      send: (request) => {
        worker.postMessage(request)
      },
      close: () => {
        worker.terminate()
      },
    }
  }
  // No workers here: the same engine on the page, a slice at a time.
  let closed = false
  const engine = createLayoutEngine({
    post: (frame) => {
      if (!closed) onFrame(frame)
    },
    later: (work) => {
      setTimeout(work, 0)
    },
    now: () => performance.now(),
  })
  return {
    send: (request) => {
      if (!closed) engine.handle(request)
    },
    close: () => {
      closed = true
      engine.handle({ type: 'stop' })
    },
  }
}

export type LayoutPhase = 'idle' | 'laying' | 'moving' | 'settled'

export interface GraphLayout {
  phase: LayoutPhase
  /** Whether every note started where it was kept (nothing was laid out again). */
  kept: boolean
  pin(node: number, x: number, y: number): void
  release(node: number): void
}

const SAVE_DELAY_MS = 400

/**
 * Lays out `model` for `scope`, calling `draw` with each frame's positions (x, y pairs). `live`:
 * the physics is on (frames as it moves); off, only the settled picture is drawn.
 */
export function useGraphLayout(options: {
  model: GraphModel | null
  scope: LayoutScope | null
  live: boolean
  local: LocalStore
  vaultId: string
  draw: (xy: Float32Array) => void
}): GraphLayout {
  const { model, scope, live, local, vaultId } = options
  const draw = useRef(options.draw)
  const liveNow = useRef(live)
  useLayoutEffect(() => {
    draw.current = options.draw
    liveNow.current = live
  })
  const scopeKey =
    scope === null
      ? ''
      : scope.kind === 'global'
        ? 'global'
        : `${String(scope.depth)}:${scope.path}`
  /** How far the picture of `model` in `scopeKey` has come; any other picture is still laying out. */
  const [progress, setProgress] = useState<{
    model: GraphModel
    scopeKey: string
    phase: LayoutPhase
    kept: boolean
  } | null>(null)
  const channel = useRef<LayoutChannel | null>(null)
  const run = useRef(0)
  const current = useRef<{ model: GraphModel; scope: LayoutScope; scopeKey: string } | null>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const frame = useCallback(
    (data: LayoutFrame) => {
      const shown = current.current
      if (data.run !== run.current || shown === null) return
      draw.current(data.xy)
      const phase: LayoutPhase = data.done ? 'settled' : 'moving'
      setProgress((now) => ({
        model: shown.model,
        scopeKey: shown.scopeKey,
        phase,
        kept: now !== null && now.model === shown.model && now.kept,
      }))
      if (!data.done) return
      const xy = Float32Array.from(data.xy)
      if (saveTimer.current !== null) clearTimeout(saveTimer.current)
      saveTimer.current = setTimeout(() => {
        saveTimer.current = null
        keepLayout(local, vaultId, shown.scope, { paths: shown.model.paths, xy }).catch(
          () => undefined,
        )
      }, SAVE_DELAY_MS)
    },
    [local, vaultId],
  )

  useEffect(() => {
    const opened = openChannel(frame)
    channel.current = opened
    return () => {
      opened.close()
      channel.current = null
      if (saveTimer.current !== null) clearTimeout(saveTimer.current)
    }
  }, [frame])

  useEffect(() => {
    if (model === null || scope === null) {
      current.current = null
      return
    }
    let cancelled = false
    const id = ++run.current
    current.current = { model, scope, scopeKey }
    const start = (stored: KeptLayout | null) => {
      if (cancelled || run.current !== id) return
      const { initial, known } = startingPlaces(stored, model.paths)
      const alpha = startingHeat(known, model.n)
      setProgress({ model, scopeKey, phase: 'laying', kept: alpha === 0 && model.n > 0 })
      channel.current?.send({
        type: 'start',
        run: id,
        n: model.n,
        edges: model.edges,
        initial: known === 0 ? null : initial,
        alpha,
        live: liveNow.current,
        seed: 1,
      })
    }
    // Positions that cannot be read are laid out again, not waited for.
    readLayout(local, vaultId, scope).then(start, () => {
      start(null)
    })
    return () => {
      cancelled = true
    }
    // `scopeKey` stands for `scope`, which may be a new object for the same graph.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, scopeKey, local, vaultId])

  useEffect(() => {
    channel.current?.send({ type: 'live', live })
  }, [live])

  const pin = useCallback((node: number, x: number, y: number) => {
    channel.current?.send({ type: 'pin', index: node, x, y })
  }, [])
  const release = useCallback((node: number) => {
    channel.current?.send({ type: 'unpin', index: node })
  }, [])

  const mine =
    model !== null &&
    progress !== null &&
    progress.model === model &&
    progress.scopeKey === scopeKey
  const phase: LayoutPhase =
    model === null || scope === null ? 'idle' : mine ? progress.phase : 'laying'
  return { phase, kept: mine && progress.kept, pin, release }
}
