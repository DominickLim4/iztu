import { useCallback, useEffect, useRef, useSyncExternalStore, type MouseEvent } from 'react'
import { useModuleHost, type LogChanges, type NewsHold } from '@/kernel'
import type { LocalStore } from '@/platform/types'
import { useOpenVault } from '@/session'
import { useProfile, useProfileStats } from './session'
import { Avatar } from './Avatar'
import { celebrationOf, readSeen, seenOf } from './model'
import { profileStrings as text } from './strings'
import './chip.css'

// The profile's small parts that live in the shell from the start (loaded right after the first
// screen, apart from the profile screen): the avatar-and-name chip, and what notices a new level or
// badge while the app is open, says it and lights the chip.

export interface ProfileChipProps {
  href: string
  current: boolean
  /** The level, once the watcher has read it; null before. */
  level: number | null
  /** Changes each time there is something to celebrate: the chip lights up once. */
  celebration: number
  onNavigate?: (event: MouseEvent<HTMLAnchorElement>) => void
}

/** Avatar and name, a link to the profile, at the foot of the sidebar and of the phone menu. */
export function ProfileChip({ href, current, level, celebration, onNavigate }: ProfileChipProps) {
  const { identity, avatar } = useProfile()
  const name = identity.status === 'ready' ? identity.value.name : ''
  return (
    <a
      href={href}
      className="app-nav-item pf-chip"
      aria-current={current ? 'page' : undefined}
      onClick={onNavigate}
      data-level={level ?? undefined}
    >
      <Avatar image={avatar} name={name} size="sm" />
      {/* Named "Perfil: Ana, nível 3": the visible name is part of it, the short "Nív. 3" is
          said in full. */}
      {name === '' ? null : <span className="ui-visually-hidden">{text.chip.prefix}</span>}
      <span className="app-nav-label pf-chip-name">{name === '' ? text.unnamed : name}</span>
      {level === null ? null : (
        <>
          <span className="app-nav-count pf-chip-level" aria-hidden="true">
            {text.chip.level(level)}
          </span>
          <span className="ui-visually-hidden">{text.chip.spokenLevel(level)}</span>
        </>
      )}
      {celebration === 0 ? null : (
        <span key={celebration} className="pf-chip-glow" aria-hidden="true" />
      )}
    </a>
  )
}

export interface CelebrationWatcherProps {
  logVersion: number
  local: LocalStore
  vaultId: string
  announce: (message: string) => void
  onLevel: (level: number) => void
  onCelebrate: () => void
}

export const seenKey = (vaultId: string) => `profile-seen:${vaultId}`

/**
 * Reads the profile's numbers whenever the log changes and compares them with what this device
 * saw last (kept in the device store): a level up or a new badge is said once in the status line.
 * The first reading is the baseline. Renders nothing.
 */
export function CelebrationWatcher({
  logVersion,
  local,
  vaultId,
  announce,
  onLevel,
  onCelebrate,
}: CelebrationWatcherProps) {
  const stats = useProfileStats(logVersion)
  // One comparison at a time, so two quick readings never announce the same thing twice.
  const queue = useRef<Promise<void>>(Promise.resolve())
  const summary = stats.status === 'ready' ? stats.value : null

  useEffect(() => {
    if (summary === null) return
    onLevel(summary.level.level)
    const key = seenKey(vaultId)
    queue.current = queue.current.then(async () => {
      const read = await local.get<unknown>(key).then(
        (value) => ({ value }),
        () => null,
      )
      if (read === null) return
      const seen = readSeen(read.value)
      const message = celebrationOf(seen, summary)
      const next = seenOf(summary)
      if (JSON.stringify(next) !== JSON.stringify(seen)) {
        try {
          await local.set(key, next)
        } catch {
          // Not remembered: the next reading compares with the older values again.
        }
      }
      if (message !== null) {
        announce(message)
        onCelebrate()
      }
    })
  }, [announce, local, onCelebrate, onLevel, summary, vaultId])

  return null
}

const NO_LOG: LogChanges = { version: () => 0, subscribe: () => () => undefined }
const NEVER_HELD: NewsHold = {
  holding: () => false,
  breaks: () => 0,
  subscribe: () => () => undefined,
}

export interface ProfileLiveProps {
  /** The level, each time it is read. */
  onLevel: (level: number) => void
  /** Something to celebrate: the chip lights up once. */
  onCelebrate: () => void
}

/**
 * The watcher over the app's module host: the numbers are read again after each event this page
 * records; a new level or badge is said on the status line (waiting for the message there to end)
 * and lights the chip, unless this device has Comemorações off, when it is simply there. While the
 * Atenção mode holds news, the glow waits for the next break as well. Renders nothing.
 */
export function ProfileLive({ onLevel, onCelebrate }: ProfileLiveProps) {
  const host = useModuleHost()
  const { announce, local } = host
  const vault = useOpenVault()
  const changes = host.logChanges ?? NO_LOG
  const logVersion = useSyncExternalStore(changes.subscribe, changes.version, changes.version)

  const celebrations = host.celebrations
  const celebrating = useCallback(() => celebrations?.() ?? true, [celebrations])
  const sayCelebration = useCallback(
    (message: string) => {
      if (celebrating()) announce(message, 'positive', { wait: true })
    },
    [announce, celebrating],
  )
  const hold = host.newsHold ?? NEVER_HELD
  const holding = useSyncExternalStore(hold.subscribe, hold.holding, hold.holding)
  const breaks = useSyncExternalStore(hold.subscribe, hold.breaks, hold.breaks)
  const holdingNow = useRef(holding)
  const glowLater = useRef(false)
  const seenBreaks = useRef(breaks)
  const celebrate = useCallback(() => {
    if (!celebrating()) return
    if (holdingNow.current) glowLater.current = true
    else onCelebrate()
  }, [celebrating, onCelebrate])
  useEffect(() => {
    holdingNow.current = holding
    const broke = breaks !== seenBreaks.current
    seenBreaks.current = breaks
    if (!glowLater.current || (holding && !broke)) return
    glowLater.current = false
    onCelebrate()
  }, [breaks, holding, onCelebrate])

  return (
    <CelebrationWatcher
      logVersion={logVersion}
      local={local}
      vaultId={vault.info.vaultId}
      announce={sayCelebration}
      onLevel={onLevel}
      onCelebrate={celebrate}
    />
  )
}
