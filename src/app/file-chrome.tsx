import type { FileChrome } from '@/kernel'
import { EntryMenu, NameField } from '@/features/notes/files'
import { useFilesHost } from './files-host'

// The notes' parts around a file a module shows on a screen of its own (`host.files`): the menu
// the tree has for the file, and the field that renames it in its title. Both act through the
// files host, as the tree does, so a rename or a move is the tree's own (tabs and panes follow).

function FileMenu({
  path,
  title,
  onRename,
}: {
  path: string
  title: string
  onRename: () => void
}) {
  const { actions } = useFilesHost()
  return <EntryMenu path={path} kind="file" title={title} files={actions} onRename={onRename} />
}

/** Whether `name` already ends with `extension`, in any case. */
function endsWith(name: string, extension: string): boolean {
  return name.toLowerCase().endsWith(extension.toLowerCase())
}

function FileRename({
  path,
  title,
  extension,
  label,
  className,
  onDone,
}: {
  path: string
  title: string
  extension: string
  label: string
  className?: string
  onDone: () => void
}) {
  const { actions } = useFilesHost()
  return (
    <NameField
      kind="file"
      {...(className === undefined ? {} : { className })}
      initial={title}
      label={label}
      onCommit={async (typed) => {
        // The name is typed without the extension, which the file keeps: it stays of its kind.
        const name = endsWith(typed.trim(), extension) ? typed : `${typed.trim()}${extension}`
        const outcome = await actions.rename(path, 'file', name)
        if (outcome.ok) onDone()
        return outcome.ok
      }}
      onCancel={onDone}
    />
  )
}

export const FILE_CHROME: FileChrome = { Menu: FileMenu, Rename: FileRename }
