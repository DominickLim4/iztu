import { useEffect, useMemo, useState } from 'react'
import type { HomeExtraBlock } from '@/features/home'
import { loadHomeBlock, useModules, type HomeBlockSpec, type ModuleHomeBlock } from '@/kernel'
import { ModulePiece } from './module-piece'
import { strings } from './strings'

// The blocks the installed modules add to Início. Each block's content arrives on demand (the
// block's `load`) when Início shows it, as a module's piece does (see ./module-piece). Início waits
// for the first load of each block it shows, as it waits for its own readings, so nothing under
// the greeting moves once drawn; a load that fails shows its notice and "Tentar de novo".

/** The first load of each block, by block: done (loaded or failed) or not yet. */
function useFirstLoads(home: readonly ModuleHomeBlock[]): ReadonlySet<HomeBlockSpec> {
  const [done, setDone] = useState<ReadonlySet<HomeBlockSpec>>(() => new Set())
  useEffect(() => {
    let alive = true
    for (const entry of home) {
      const settle = () => {
        if (!alive) return
        setDone((before) => (before.has(entry.block) ? before : new Set([...before, entry.block])))
      }
      // The same load the block's piece asks for (kept by the registry): one attempt for both.
      loadHomeBlock(entry).then(settle, settle)
    }
    return () => {
      alive = false
    }
  }, [home])
  return done
}

/** The blocks the installed modules declare, each with its content loading by itself. */
export function useModuleHomeBlocks(): readonly HomeExtraBlock[] {
  const { home } = useModules()
  const loaded = useFirstLoads(home)
  const blocks = useMemo(
    () =>
      home.map((entry) => {
        const load = () => loadHomeBlock(entry).then(({ Block }) => Block)
        // Hiding the module's area from the navigation takes its blocks away; a module with no
        // area keeps them.
        const area = entry.module.nav === undefined ? null : entry.module.id
        const from = entry.module.label
        const bare = entry.block.bare === true
        return {
          entry,
          block: {
            id: entry.block.id,
            label: entry.block.label,
            description:
              entry.block.description ??
              (area === null
                ? strings.moduleParts.blockFrom(from)
                : strings.moduleParts.blockFromArea(from)),
            order: entry.block.order,
            area,
            bare,
            content: (
              <ModulePiece load={load} failed={strings.moduleParts.blockFailed} bare={bare} />
            ),
          },
        }
      }),
    [home],
  )
  return useMemo(
    () =>
      blocks.map(({ entry, block }) =>
        loaded.has(entry.block) ? block : { ...block, pending: true },
      ),
    [blocks, loaded],
  )
}
