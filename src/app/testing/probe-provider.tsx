import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import {
  defineProvider,
  registerModuleCommands,
  useModuleHost,
  type AnyModule,
  type ModuleHost,
  type ModuleProvider,
  type ModuleStart,
} from '@/kernel'
import type { ProbeNotes } from './probe-notes'

// The probe's provider: a count its screen shows, its declared command "Contar na sonda" adds to
// (through the store the provider feeds) and "Zerar a sonda", which it registers while the count
// is above zero, sets back. It also hands its screen the trash the provider itself was lent.

const ProbeCount = createContext<number | null>(null)
const ProbeTrash = createContext<ModuleHost['trash'] | null>(null)
const ProbeStarted = createContext<ProbeStart | null>(null)

/** Where the device keeps what the probe's start reads before the first render. */
export const PROBE_START_KEY = 'sonda-inicio'

/** What the probe's start makes: what it read from the device and took out of the address. */
export interface ProbeStart {
  read: string
  captured: string | null
  /** The page's entry runs this once; a test reads how often its provider was handed it. */
  made: number
}

/** The probe's start: reads its device key, takes `?sonda=…` out of the address to its list. */
function probeStart(): ModuleStart<ProbeStart, string, string> {
  let made = 0
  return {
    capture: {
      query: ['sonda'],
      fragment: [],
      take: (href) => {
        const value = new URL(href).searchParams.get('sonda')
        return value === null ? null : { value, show: { name: 'module', module: 'sonda' } }
      },
    },
    read: (local) =>
      local
        .get<unknown>(PROBE_START_KEY)
        .then((value) => (typeof value === 'string' ? value : 'nada')),
    unread: 'não lido',
    make: (read, _source, captured) => {
      made += 1
      return { read, captured, made }
    },
  }
}

/** What the probe's start made, as its provider was handed it; null outside it. */
export function useProbeStart(): ProbeStart | null {
  return useContext(ProbeStarted)
}

/** The trash the probe's provider was lent; null outside it. */
export function useProviderTrash(): ModuleHost['trash'] | null {
  return useContext(ProbeTrash)
}

/** The count of the probe's provider; null outside it. */
export function useProbeCount(): number | null {
  return useContext(ProbeCount)
}

export interface ProbeCounter {
  provider: ModuleProvider
  /** Whether the provider is mounted: "Contar na sonda" is offered only then. */
  mounted(): boolean
  /** Adds one to the mounted provider's count; nothing without one. */
  add(): void
}

/**
 * A probe's provider and the store its declared command reaches it by; `probe` is its module. With
 * `notes`, the provider feeds the notes the probe types while it is mounted.
 */
export function createProbeCounter(probe: () => AnyModule, notes?: ProbeNotes): ProbeCounter {
  const store: { add: (() => void) | null } = { add: null }

  function ProbeProvider({ start, children }: { start: ProbeStart; children: ReactNode }) {
    const [count, setCount] = useState(0)
    const { trash } = useModuleHost()
    useEffect(() => notes?.attach(), [])
    useEffect(() => {
      store.add = () => {
        setCount((current) => current + 1)
      }
      return () => {
        store.add = null
      }
    }, [])
    const counted = count > 0
    useEffect(() => {
      if (!counted) return undefined
      return registerModuleCommands(probe(), [
        {
          id: 'sonda.zerar',
          title: 'Zerar a sonda',
          keywords: ['sonda', 'zerar'],
          run: () => {
            setCount(0)
          },
        },
      ])
    }, [counted])
    return (
      <ProbeStarted value={start}>
        <ProbeTrash value={trash}>
          <ProbeCount value={count}>{children}</ProbeCount>
        </ProbeTrash>
      </ProbeStarted>
    )
  }

  return {
    provider: defineProvider<ProbeStart>({ Provider: ProbeProvider, start: probeStart() }),
    mounted: () => store.add !== null,
    add: () => store.add?.(),
  }
}
