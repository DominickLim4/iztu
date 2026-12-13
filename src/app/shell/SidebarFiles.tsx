import { useMemo } from 'react'
import { FileTree, type TreeCreate } from '@/features/notes/files'
import { useModules, type Announce, type ModuleRegistry } from '@/kernel'
import { shownPath, useFilesHost } from '@/app/files-host'
import { formatShortcut } from '@/app/commands/shortcuts'
import { navigate, routeForFile, type Route } from '@/app/router'
import { useAnnounce } from '@/app/shell/Announcer'
import { useTreeViewState } from '@/app/shell/tree-view'

export interface SidebarFilesProps {
  route: Route
  apple: boolean
  variant?: 'sidebar' | 'sheet'
  onNavigate?: () => void
}

/** The files the modules in use offer to create in a folder of the tree, in the list's order. */
function treeCreates(modules: ModuleRegistry, announce: Announce): TreeCreate[] {
  return modules.files.flatMap(({ kind }): TreeCreate[] => {
    const create = kind.create
    if (create === undefined) return []
    return [
      {
        id: kind.extension,
        label: create.here,
        icon: kind.icon,
        create: (dir) => {
          create.make(dir).then(
            (path) => {
              navigate(routeForFile(path))
            },
            () => {
              announce(create.failed, 'negative')
            },
          )
        },
      },
    ]
  })
}

/**
 * The person's notes (or, by choice, every file of the vault), in the sidebar under the
 * navigation or in the phone menu.
 */
export function SidebarFiles({ route, apple, variant = 'sidebar', onNavigate }: SidebarFilesProps) {
  const { actions, local, vaultId, openEntry, treeView } = useFilesHost()
  const view = useTreeViewState(treeView)
  const modules = useModules()
  const announce = useAnnounce()
  const creates = useMemo(() => treeCreates(modules, announce), [announce, modules])
  return (
    <FileTree
      vaultId={vaultId}
      local={local}
      actions={actions}
      current={shownPath(route)}
      onOpen={openEntry}
      apple={apple}
      formatShortcut={(shortcut) => formatShortcut(shortcut, apple)}
      variant={variant}
      view={view}
      onViewChange={(next) => {
        void treeView.set(next)
      }}
      onAnnounce={(message, tone) => {
        announce(message, tone)
      }}
      onOpenTrash={() => {
        navigate({ name: 'trash' })
      }}
      creates={creates}
      {...(onNavigate === undefined ? {} : { onNavigate })}
    />
  )
}
