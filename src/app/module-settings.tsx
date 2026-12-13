import { useMemo } from 'react'
import type { SettingsExtraRow } from '@/features/settings'
import { loadSettingsRow, useModules } from '@/kernel'
import { useSession } from '@/session'
import { ModulePiece } from './module-piece'
import { strings } from './strings'

// The rows the installed modules add to Configurações. Each row's control arrives on demand (the
// row's `load`) when its section shows, as a module's piece does (see ./module-piece).

/**
 * The rows the installed modules declare, each with its control loading by itself; a row only for
 * the browser is left out where the vault is a folder of the computer (the installed app).
 */
export function useModuleSettingsRows(): readonly SettingsExtraRow[] {
  const { settings } = useModules()
  const browser = useSession().vaultFolders() === null
  return useMemo(
    () =>
      settings
        .filter((entry) => browser || entry.row.only !== 'browser')
        .map((entry) => {
          const load = () => loadSettingsRow(entry).then(({ Row }) => Row)
          return {
            key: `${entry.module.id}:${entry.row.id}`,
            section: entry.row.section,
            order: entry.row.order,
            title: entry.row.title,
            text: entry.row.text,
            content: <ModulePiece load={load} failed={strings.moduleParts.settingFailed} />,
          }
        }),
    [browser, settings],
  )
}
