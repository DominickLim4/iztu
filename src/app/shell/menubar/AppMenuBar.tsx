import { Ellipsis } from 'lucide-react'
import { useCallback, useMemo } from 'react'
import type { VaultPath } from '@/platform/types'
import { useToday } from '@/session'
import { MenuBar } from '@/ui/MenuBar'
import { useLogVersion } from '@/app/events-host'
import { useFilesHost } from '@/app/files-host'
import { navigate, type Route } from '@/app/router'
import { strings } from '@/app/strings'
import type { AreaActions, NavLayout } from '@/app/shell/nav-model'
import type { NavCounts } from '@/app/shell/NavList'
import { useMenuData } from './data'
import { iconsOf } from './icons'
import { buildMenus } from './menus'
import { useModuleMenuData, useModuleMenus } from './module-menus'

// The sidebar's menus beside its areas read the same menus: they come with this module.
export { NavFlyout } from './NavFlyout'
export { NavDrag } from '@/app/shell/NavDrag'

export interface AppMenuBarProps {
  route: Route
  counts: NavCounts
  /** The areas' order, groups and hidden ones. */
  layout: NavLayout
  /** What a right click on a top item offers. */
  areaActions: AreaActions
  /** Makes sure the sidebar is shown (a folder of "Minhas notas" is shown in it). */
  showSidebar: () => void
  /** The groups shown as one item each (their ids), kept on the device with the sidebar's. */
  folded?: ReadonlySet<string>
  /** Folds or unfolds a group. */
  onFold?: (group: string, folded: boolean) => void
  /** Enxuto: each area by its icon alone, its menu starting with its name, no group folded. */
  slim?: boolean
}

const SLIM_MORE = { ...strings.menubar.more, icon: <Ellipsis aria-hidden="true" /> }

/** The menu bar across the top, on a device that chose it over the sidebar. */
export function AppMenuBar({
  route,
  counts,
  layout,
  areaActions,
  showSidebar,
  folded,
  onFold,
  slim = false,
}: AppMenuBarProps) {
  const logVersion = useLogVersion()
  const data = useMenuData()
  const today = useToday()
  const { actions } = useFilesHost()

  const revealFolder = useCallback(
    (path: VaultPath) => {
      navigate({ name: 'notes', resume: false })
      showSidebar()
      // The tree is in the sidebar, which the notes area shows: once it is on screen, the folder
      // opens there and takes the keyboard.
      requestAnimationFrame(() => {
        actions.request({ type: 'reveal', path, open: true })
      })
    },
    [actions, showSidebar],
  )

  const icons = useMemo(() => iconsOf(layout), [layout])
  const moduleMenus = useModuleMenus(layout)
  const moduleMenuData = useModuleMenuData(moduleMenus, logVersion)
  const menus = useMemo(
    () =>
      buildMenus(data, {
        route,
        today,
        counts,
        icons,
        layout,
        areaActions,
        moduleMenus,
        moduleMenuData,
        ...(folded === undefined ? {} : { folded }),
        ...(onFold === undefined ? {} : { fold: onFold }),
        titled: slim,
        go: (next) => {
          navigate(next)
        },
        openDaily: () => {
          void actions.openDaily()
        },
        revealFolder,
      }),
    [
      actions,
      areaActions,
      counts,
      data,
      folded,
      icons,
      layout,
      moduleMenuData,
      moduleMenus,
      onFold,
      revealFolder,
      route,
      slim,
      today,
    ],
  )

  return (
    <MenuBar
      label={strings.menubar.label}
      menus={menus}
      more={slim ? SLIM_MORE : strings.menubar.more}
      iconsOnly={slim}
      className="app-menubar"
    />
  )
}
