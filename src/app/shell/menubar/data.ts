import { useEffect, useState } from 'react'
import { buildTree, isHiddenIn, viewTree } from '@/features/notes/files'
import type { VaultFS, VaultPath } from '@/platform/types'
import { useOpenVault, useVaultIndex } from '@/session'
import { trackIndexChanges, type VaultIndex } from '@/vault'

// What the menu bar's menus list, read from the index in the background (never when a menu opens)
// and kept small: each area's facts, cut to what a menu can show. Read once when the bar appears,
// then again for the areas a change touches, at most every few seconds.

/** Changes reach the menus at most this often: typing in a note does not reread everything. */
export const EVERY_MS = 2000
/** What a menu shows of a list it lists in full elsewhere, before "Ver todos…". */
export const MENU_CAP = 12
const RECENT_NOTES = 8
const TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone

export interface FolderSummary {
  path: VaultPath
  name: string
  children: { path: VaultPath; name: string }[]
}

export interface NotesSummary {
  folders: FolderSummary[]
  recent: { path: VaultPath; title: string }[]
  /** Notes in "Minhas notas". */
  total: number
}

export interface MenuData {
  notes: NotesSummary | null
  review: number | null
}

export const NO_MENU_DATA: MenuData = {
  notes: null,
  review: null,
}

export type MenuArea = Exclude<keyof MenuData, never>

const AREAS: readonly MenuArea[] = ['review', 'notes']

// ---- summaries (pure) --------------------------------------------------------------------------

export function notesSummary(
  tree: Parameters<typeof buildTree>[0],
  notes: readonly { path: VaultPath; title: string; mtime: number }[],
): NotesSummary {
  const view = viewTree(buildTree(tree), 'notes')
  const folders = view.children
    .filter((node) => node.kind === 'dir')
    .map((node) => ({
      path: node.path,
      name: node.name,
      children: node.children
        .filter((child) => child.kind === 'dir')
        .map((child) => ({ path: child.path, name: child.name })),
    }))
  const own = notes.filter((note) => !isHiddenIn('notes', note.path))
  const recent = [...own]
    .sort((a, b) => b.mtime - a.mtime)
    .slice(0, RECENT_NOTES)
    .map(({ path, title }) => ({ path, title }))
  return { folders, recent, total: own.length }
}

// ---- reading -----------------------------------------------------------------------------------

type Read = (index: VaultIndex, fs: VaultFS) => Promise<Partial<MenuData>>

const readers: Record<MenuArea, Read> = {
  notes: async (index) => {
    const [tree, notes] = await Promise.all([index.tree(), index.noteList()])
    return { notes: notesSummary(tree, notes) }
  },
  review: async (index) => {
    const queue = await index.reviewQueue(new Date().toISOString(), TIME_ZONE)
    return { review: queue.counts.due + queue.fresh.length }
  },
}

/** The areas whose menus a change at these paths can alter ([''] or none known: every area). */
export function areasTouched(paths: readonly VaultPath[]): Set<MenuArea> {
  if (paths.length === 0 || paths.includes('')) return new Set(AREAS)
  const areas = new Set<MenuArea>(['review'])
  for (const path of paths) {
    if (!isHiddenIn('notes', path)) areas.add('notes')
  }
  return areas
}

/** Areas the event log feeds: due cards. */
const LOG_AREAS: readonly MenuArea[] = ['review']

/**
 * The menus' data while the bar is shown: read in the background when it appears and again after
 * changes (by area), so opening a menu never waits for the index.
 */
export function useMenuData(logVersion: number): MenuData {
  const index = useVaultIndex()
  const vault = useOpenVault()
  const [state, setState] = useState<{ index: VaultIndex; data: MenuData } | null>(null)

  useEffect(() => {
    if (index === null) return
    let alive = true
    let timer: ReturnType<typeof setTimeout> | null = null
    const pending = new Set<MenuArea>()
    const read = (areas: Iterable<MenuArea>) => {
      for (const area of areas) {
        readers[area](index, vault.fs).then(
          (part) => {
            if (!alive) return
            setState((previous) => ({
              index,
              data: { ...(previous?.index === index ? previous.data : NO_MENU_DATA), ...part },
            }))
          },
          () => {
            // A menu that cannot be read keeps what it showed; the area's screen says what failed.
          },
        )
      }
    }
    const flush = () => {
      timer = null
      const areas = [...pending]
      pending.clear()
      read(areas)
    }
    const later = (areas: Iterable<MenuArea>) => {
      for (const area of areas) pending.add(area)
      timer ??= setTimeout(flush, EVERY_MS)
    }
    read(AREAS)
    // Only changes, and the index turning ready again (never the progress of a scan).
    const changes = trackIndexChanges()
    const stop = index.subscribe((event) => {
      if (!changes(event)) return
      later(areasTouched(event.changed))
    })
    return () => {
      alive = false
      if (timer !== null) clearTimeout(timer)
      stop()
    }
  }, [index, vault])

  // The log changed (a lesson done, a review, an attempt): the areas it feeds, read again.
  useEffect(() => {
    if (index === null || logVersion === 0) return
    let alive = true
    for (const area of LOG_AREAS) {
      readers[area](index, vault.fs).then(
        (part) => {
          if (alive) {
            setState((previous) =>
              previous?.index === index ? { index, data: { ...previous.data, ...part } } : previous,
            )
          }
        },
        () => undefined,
      )
    }
    return () => {
      alive = false
    }
  }, [index, logVersion, vault])

  return state !== null && state.index === index ? state.data : NO_MENU_DATA
}
