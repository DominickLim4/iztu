import type { Editor } from '@tiptap/core'
import { Brain, Ellipsis, Link2, Pencil, Pin, PinOff, Type } from 'lucide-react'
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type Ref,
} from 'react'
import type { VaultPath } from '@/platform/types'
import {
  dirname,
  frontmatterKeyRaw,
  MARKER_KEY,
  noteMarkerOf,
  noteMarkerValue,
  plainNoteTitle,
  isPlainNote,
  type FrontmatterValue,
  type NoteMarker,
} from '@/vault'
import {
  Button,
  IconButton,
  loadFace,
  Menu,
  MenuContent,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
  Notice,
  ReadingWidthChoices,
  type FaceId,
  type ReadingWidthChoice,
} from '@/ui'
import { useReadingWidth } from '@/session'
import { FaceChoices } from '@/features/notes/FaceChoices'
import {
  noteFacesOf,
  setNoteFace,
  type FacePart,
  type NoteFaceControls,
} from '@/features/notes/faces'
import { useBacklinks } from '@/features/notes/backlinks/BacklinksPanel'
import type { FileActions } from '@/features/notes/files/actions'
import { EntryMenu, type EntryAction } from '@/features/notes/files/EntryMenu'
import { ImportanceShape, MarkerSign } from '@/features/notes/files/MarkerSign'
import { NameField } from '@/features/notes/files/NameField'
import type { NoteBuffer } from '@/features/notes/buffer/note-buffer'
import type { NoteEditorContext } from '@/features/notes/editor/context'
import { NoteEditor } from '@/features/notes/editor/NoteEditor'
import type { ExplainDraft } from '@/features/notes/explain/drafts'
import { ExplainView } from '@/features/notes/explain/ExplainView'
import { noteCreated } from '@/features/notes/note-dates'
import { NoteReader } from '@/features/notes/reader/NoteReader'
import { notesStrings } from '@/features/notes/strings'
import { shownTitle, useNoteTitlesRevision, useTypedNote } from '@/features/notes/slots'
import type { NotesRuntime } from '@/features/notes/workspace/runtime'
import { ConflictBanner, ConflictComparison } from './ConflictBanner'
import { MissingBanner } from './MissingBanner'
import { NoteDates } from './NoteDates'
import { SaveStatus } from './SaveStatus'

const text = notesStrings

export type Announce = (message: string, tone?: 'positive' | 'negative') => void

export interface NoteViewProps {
  runtime: NotesRuntime
  path: VaultPath
  headingRef: Ref<HTMLHeadingElement>
  apple: boolean
  /** Shows a note here, or beside this view with `beside`. */
  open: (path: VaultPath, options?: { beside?: boolean }) => void
  closeTab: (path: VaultPath) => void
  /** Called when the tab of this note is to close because its text was discarded. */
  discarded: (next: VaultPath | null) => void
  announce: Announce
  files: FileActions
  /** Whether the backlinks are shown beside (or over, on a phone) the note. */
  backlinksOpen: boolean
  onToggleBacklinks: () => void
  onEditor?: (editor: Editor | null) => void
}

export function noteTitle(path: VaultPath): string {
  return path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/i, '')
}

function folderOf(path: VaultPath): string {
  const slash = path.lastIndexOf('/')
  return slash === -1 ? '' : path.slice(0, slash)
}

/** The note's place, read as the sidebar names it: "Notas / estruturas", "Cursos / grafos". */
export function folderTrail(folder: string): string {
  if (folder === '') return text.note.folderRoot
  const [top = '', ...rest] = folder.split('/')
  const area = text.note.areas[top.toLowerCase()]
  return [area ?? top, ...rest].join(' / ')
}

function NoteHeader({
  path,
  title,
  headingRef,
  files,
  status,
  children,
  banner,
  faces,
  marker,
  onExplain,
  width,
  dates,
  keepsTitle = false,
}: {
  path: VaultPath
  /** The note's shown name: its typed title, or its file name. */
  title: string
  headingRef: Ref<HTMLHeadingElement>
  /** Given when the title can be renamed in place. */
  files?: FileActions
  /**
   * The save state, on the line of the folder: it changes while the person types, so it never
   * shares a line with the title, whose wrapping would follow it.
   */
  status?: ReactNode
  children?: ReactNode
  /** A state that waits for the person (a conflict, a missing file), under the title. */
  banner?: ReactNode
  /** The note's faces, offered in its "⋯" menu. */
  faces?: NoteFaceControls
  /** The note's importance marker, shown by the folder and set from its "⋯" menu. */
  marker?: NoteMarkerControls
  /** "Explicar de memória", first in the "⋯" menu. */
  onExplain?: () => void
  /** "Largura do texto" (Confortável or Ampla) in the "⋯" menu: one choice for notes and courses. */
  width?: NoteWidthControls
  /** The line of dates under the title; a blank line of the same height while not known. */
  dates?: ReactNode
  /** A plain note: renamed to a title its file name cannot hold, it keeps that title. */
  keepsTitle?: boolean
}) {
  // The field takes the focus once the menu has given it back.
  const actions: EntryAction[] =
    onExplain === undefined
      ? []
      : [{ label: text.noteMenu.explain, icon: <Brain aria-hidden="true" />, run: onExplain }]
  // The typed note's own menu (no rename, no move) runs its actions the same way.
  const typedAfter = useRef<(() => void) | null>(null)
  const folder = folderOf(path)
  const [renaming, setRenaming] = useState(false)

  useEffect(() => {
    if (files === undefined) return
    return files.onRequest((request) => {
      if (request.type === 'rename' && request.path === path) setRenaming(true)
    })
  }, [files, path])

  return (
    <header className="note-head">
      <div className="note-head-meta">
        <div className="note-place">
          <p className="note-folder" title={folder === '' ? undefined : folder}>
            {folderTrail(folder)}
          </p>
          {marker === undefined ? null : <MarkerSign marker={marker.marker} labelled />}
        </div>
        {status}
      </div>
      <div className="note-title-row">
        {renaming && files !== undefined ? (
          <NameField
            kind="note"
            className="note-title-field"
            initial={title}
            label={text.rename.label}
            keepsTitle={keepsTitle}
            onCommit={async (typed) => {
              const outcome = await files.rename(path, 'note', typed)
              if (outcome.ok) setRenaming(false)
              return outcome.ok
            }}
            onCancel={() => {
              setRenaming(false)
            }}
          />
        ) : (
          <div className="note-title-line">
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="note-title"
              onKeyDown={(event) => {
                if (event.key === 'F2' && files !== undefined) {
                  event.preventDefault()
                  setRenaming(true)
                }
              }}
            >
              {title}
            </h1>
            {files === undefined ? null : (
              <IconButton
                className="note-title-edit"
                label={text.rename.edit}
                shortcut="F2"
                icon={<Pencil />}
                onClick={() => {
                  setRenaming(true)
                }}
              />
            )}
          </div>
        )}
        <div className="note-head-end">
          {children}
          {renaming ? null : files !== undefined ? (
            <EntryMenu
              path={path}
              kind="note"
              title={title}
              files={files}
              onRename={() => {
                setRenaming(true)
              }}
              actions={actions}
              {...(faces === undefined && marker === undefined && width === undefined
                ? {}
                : {
                    extra: (
                      <>
                        {marker === undefined ? null : <MarkerMenuItems controls={marker} />}
                        {faces === undefined ? null : <FaceMenuItems faces={faces} />}
                        {width === undefined ? null : <WidthMenuItems controls={width} />}
                      </>
                    ),
                  })}
            />
          ) : faces !== undefined ||
            marker !== undefined ||
            width !== undefined ||
            actions.length > 0 ? (
            // A typed note is not renamed or moved here; its fonts still are its own.
            <Menu>
              <MenuTrigger asChild>
                <IconButton label={text.noteMenu.label(title)} icon={<Ellipsis />} />
              </MenuTrigger>
              <MenuContent
                align="end"
                onCloseAutoFocus={(event) => {
                  const run = typedAfter.current
                  typedAfter.current = null
                  if (run === null) return
                  event.preventDefault()
                  run()
                }}
              >
                {actions.map((action) => (
                  <MenuItem
                    key={action.label}
                    icon={action.icon}
                    onSelect={() => {
                      typedAfter.current = action.run
                    }}
                  >
                    {action.label}
                  </MenuItem>
                ))}
                {actions.length === 0 ? null : <MenuSeparator />}
                {marker === undefined ? null : <MarkerMenuItems controls={marker} />}
                {faces === undefined ? null : <FaceMenuItems faces={faces} />}
                {width === undefined ? null : <WidthMenuItems controls={width} />}
              </MenuContent>
            </Menu>
          ) : null}
        </div>
      </div>
      {dates ?? <NoteDates mtime={null} created={null} />}
      {banner}
    </header>
  )
}

export interface NoteWidthControls {
  value: ReadingWidthChoice
  set: (width: ReadingWidthChoice) => void
}

/** "Largura do texto", after the faces: what the text looks like, like them. */
function WidthMenuItems({ controls }: { controls: NoteWidthControls }) {
  return (
    <>
      <MenuSeparator />
      <ReadingWidthChoices value={controls.value} onChange={controls.set} />
    </>
  )
}

export interface NoteMarkerControls {
  marker: NoteMarker
  set: (marker: NoteMarker) => void
}

const NO_LEVEL = 'none'
const LEVEL_CHOICES = ['alta', 'media', 'baixa', NO_LEVEL] as const
type LevelChoice = (typeof LEVEL_CHOICES)[number]

/** "Importância" (alta, média, baixa or none) and "Fixar no topo" of a note's "⋯" menu. */
function MarkerMenuItems({ controls }: { controls: NoteMarkerControls }) {
  const { marker, set } = controls
  const words = text.files.marker
  return (
    <>
      <MenuSub>
        <MenuSubTrigger icon={<ImportanceShape level={marker.importance ?? 'alta'} />}>
          {words.menu}
        </MenuSubTrigger>
        <MenuSubContent>
          <MenuRadioGroup<LevelChoice>
            value={marker.importance ?? NO_LEVEL}
            values={LEVEL_CHOICES}
            onValueChange={(choice) => {
              set({ ...marker, importance: choice === NO_LEVEL ? null : choice })
            }}
          >
            {(['alta', 'media', 'baixa'] as const).map((level) => (
              <MenuRadioItem key={level} value={level} icon={<ImportanceShape level={level} />}>
                {words.choice[level]}
              </MenuRadioItem>
            ))}
            <MenuRadioItem value={NO_LEVEL}>{words.choice.none}</MenuRadioItem>
          </MenuRadioGroup>
        </MenuSubContent>
      </MenuSub>
      <MenuItem
        icon={marker.pinned ? <PinOff aria-hidden="true" /> : <Pin aria-hidden="true" />}
        onSelect={() => {
          set({ ...marker, pinned: !marker.pinned })
        }}
      >
        {marker.pinned ? words.unpin : words.pin}
      </MenuItem>
      <MenuSeparator />
    </>
  )
}

/** "Fonte dos títulos" and "Fonte do texto" of a note's "⋯" menu, each a list of faces. */
function FaceMenuItems({ faces }: { faces: NoteFaceControls }) {
  return (
    <>
      {(['title', 'text'] as const satisfies readonly FacePart[]).map((part) => (
        <MenuSub key={part}>
          <MenuSubTrigger icon={<Type aria-hidden="true" />}>
            {text.faces.menu[part]}
          </MenuSubTrigger>
          <MenuSubContent className="note-faces-menu">
            <FaceChoices part={part} controls={faces} />
          </MenuSubContent>
        </MenuSub>
      ))}
    </>
  )
}

function BacklinksToggle({
  path,
  open,
  onToggle,
}: {
  path: VaultPath
  open: boolean
  onToggle: () => void
}) {
  const data = useBacklinks(path)
  const count = data.status === 'ready' ? data.value.backlinks.length : null
  return (
    <button
      type="button"
      className="note-backlinks-toggle"
      aria-pressed={open}
      title={open ? text.backlinks.hide : text.backlinks.show}
      onClick={onToggle}
    >
      <Link2 aria-hidden="true" />
      {/* The name is what the button shows, after what it does: "Mostrar backlinks 2". */}
      <span className="ui-visually-hidden">
        {open ? text.backlinks.hide : text.backlinks.show}{' '}
      </span>
      <span>{count ?? '–'}</span>
    </button>
  )
}

/** Fetches the faces a note picked (Jost, the app's own, is always there). */
function useFacesLoaded(title: FaceId | null, body: FaceId | null): void {
  useEffect(() => {
    if (title !== null) void loadFace(title)
    if (body !== null) void loadFace(body)
  }, [title, body])
}

/** One note in the notes area: its header with the save state, then the editor or a decision. */
export function NoteView(props: NoteViewProps) {
  const { runtime, path, headingRef } = props
  const snapshot = useSyncExternalStore(runtime.workspace.subscribe, runtime.workspace.getSnapshot)
  const entry = snapshot.entries.get(path)
  const typed = useTypedNote(runtime.types, path)
  useNoteTitlesRevision(runtime.links)
  const title = shownTitle(typed, path, runtime.links.titleOf(path))
  // One editor per note: a note written elsewhere (a lesson on its course's screen) waits here.
  const [owner] = useState(() => ({}))
  const { workspace } = runtime
  useEffect(() => {
    const release = workspace.attach(path, owner)
    return () => {
      void release()
    }
  }, [owner, path, workspace])
  const writer = workspace.writerOf(path)
  // Read here too, so a note that is still loading already has its width: nothing jumps.
  const [width] = useReadingWidth(runtime.local)
  const widthAttribute = width ?? 'comfortable'

  if (entry === undefined || entry.kind === 'loading') {
    return (
      <article className="note" data-width={widthAttribute} aria-busy="true">
        <NoteHeader
          path={path}
          title={title}
          headingRef={headingRef}
          status={
            <p className="note-status" data-tone="busy">
              {text.note.loading}
            </p>
          }
        />
        <div className="note-skeleton" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </div>
      </article>
    )
  }

  if (entry.kind === 'failed') {
    return (
      <article className="note" data-width={widthAttribute}>
        <NoteHeader path={path} title={title} headingRef={headingRef} />
        <div className="note-problem">
          <Notice tone="negative" role="alert">
            {entry.code === 'not-found' ? text.note.notFound : text.note.unreadable}
          </Notice>
          <Button
            onClick={() => {
              props.closeTab(path)
            }}
          >
            {text.note.closeTab}
          </Button>
        </div>
      </article>
    )
  }

  if (writer !== null && writer !== owner) {
    return (
      <article className="note" data-width={widthAttribute}>
        <NoteHeader
          path={path}
          title={title}
          headingRef={headingRef}
          status={<SaveStatus view={entry.buffer.getView()} />}
        />
        <div className="note-problem">
          <Notice tone="neutral">{text.note.writtenElsewhere}</Notice>
        </div>
      </article>
    )
  }

  return <OpenNote {...props} buffer={entry.buffer} />
}

function OpenNote({
  runtime,
  buffer,
  headingRef,
  apple,
  open,
  discarded,
  announce,
  files,
  backlinksOpen,
  onToggleBacklinks,
  onEditor,
}: NoteViewProps & { buffer: NoteBuffer }) {
  const view = useSyncExternalStore(buffer.subscribe, buffer.getView)
  const defaults = useSyncExternalStore(
    runtime.defaultFaces.subscribe,
    runtime.defaultFaces.getSnapshot,
  )
  const chosen = useMemo(() => noteFacesOf(view.frontmatter), [view.frontmatter])
  const faces = useMemo<NoteFaceControls>(
    () => ({
      chosen,
      defaults,
      pick: (part, face) => {
        if (!setNoteFace(buffer, part, face).ok) announce(text.faces.refused, 'negative')
      },
    }),
    [announce, buffer, chosen, defaults],
  )
  useFacesLoaded(chosen.title, chosen.text)
  // Confortável or Ampla: one choice on the device for the notes and the courses.
  const [sharedWidth, setWidth] = useReadingWidth(runtime.local)
  const width = useMemo<NoteWidthControls>(
    () => ({ value: sharedWidth ?? 'comfortable', set: setWidth }),
    [setWidth, sharedWidth],
  )
  const marker = useMemo<NoteMarkerControls>(() => {
    const frontmatter = view.frontmatter ?? ''
    return {
      marker: noteMarkerOf(frontmatter),
      set: (next) => {
        // Only the marker line changes, saved with the rest of the note like any edit.
        const value = noteMarkerValue(next, frontmatterKeyRaw(frontmatter, MARKER_KEY))
        if (!buffer.setFrontmatterValue(MARKER_KEY, value).ok) {
          announce(text.files.status.markRefused(`“${noteTitle(buffer.path)}”`), 'negative')
        }
      },
    }
  }, [announce, buffer, view.frontmatter])
  const typed = useTypedNote(runtime.types, view.path)
  // A plain note's own title is read from its text as it is now: a rename shows at once. A note
  // of a module, known to it or not (`type`, or a file of a module's folder), is never named so.
  const plain = typed === null && isPlainNote(view.path, view.frontmatter ?? '')
  const title = shownTitle(
    typed,
    view.path,
    plain ? plainNoteTitle(view.path, view.frontmatter ?? '') : null,
  )
  const Accessory =
    typed !== null && Object.hasOwn(runtime.accessories, typed.type)
      ? runtime.accessories[typed.type]
      : undefined
  const setFrontmatter = useCallback(
    (key: string, value: FrontmatterValue | null) => buffer.setFrontmatterValue(key, value).ok,
    [buffer],
  )
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  // A note just created takes the keyboard focus, once; a task opened from a list, its line.
  const [focus] = useState(() => {
    const request = runtime.takeFocus(buffer.path)
    if (request === null) return false
    if (request.reveal !== null) return { reveal: request.reveal }
    return request.taskLine === null ? true : { taskLine: request.taskLine }
  })

  const context = useMemo<NoteEditorContext>(
    () => ({
      path: () => buffer.path,
      links: {
        resolve: (target, from) => runtime.links.resolve(target, from),
        suggest: (query, from) => runtime.links.suggest(query, from),
        subscribe: (listener) => runtime.links.subscribe(listener),
        whenLoaded: () => runtime.links.whenLoaded(),
        titled: (title, from) => runtime.links.titled(title, from),
      },
      openNote: (path, options) => {
        // A note made from the selection takes the keys once it shows, as a new note does.
        if (options?.focus === true) runtime.requestFocus(path)
        open(path, options?.beside === true ? { beside: true } : undefined)
      },
      createNote: (title) => runtime.workspace.createNote(dirname(buffer.path), title),
      createLinkedNote: (target) => {
        runtime.workspace.createLinkedNote(target, buffer.path).then(
          (created) => {
            announce(text.notices.linkCreated(noteTitle(created)), 'positive')
            runtime.requestFocus(created)
            open(created)
          },
          () => {
            announce(text.notices.linkCreateFailed, 'negative')
          },
        )
      },
      images: runtime.images,
      addAttachment: (file) => runtime.storeAttachment(file),
      linkTextFor: (target, from) => runtime.links.linkTextFor(target, from),
      announce,
      apple,
      ...(runtime.embeds === null ? {} : { embeds: runtime.embeds }),
      ...(runtime.createDrawing === null ? {} : { createDrawing: runtime.createDrawing }),
      ...(runtime.blocks === null ? {} : { blocks: runtime.blocks }),
      ...(runtime.liveBlocks === null ? {} : { liveBlocks: runtime.liveBlocks }),
    }),
    [announce, apple, buffer, open, runtime],
  )

  const act = (work: () => Promise<void>, failed: string) => {
    setBusy(true)
    setFailure(null)
    work().then(
      () => {
        setBusy(false)
      },
      () => {
        setBusy(false)
        setFailure(failed)
      },
    )
  }

  // The editor in use, for the comparison to follow the typing.
  const [editor, setEditor] = useState<Editor | null>(null)
  const handleEditor = useCallback(
    (created: Editor | null) => {
      setEditor(created)
      onEditor?.(created)
    },
    [onEditor],
  )
  const subscribeEdits = useCallback(
    (listener: () => void) => {
      if (editor === null) return () => undefined
      editor.on('update', listener)
      return () => {
        editor.off('update', listener)
      }
    },
    [editor],
  )
  const mine = useCallback(() => buffer.mine(), [buffer])
  const [comparingWanted, setComparing] = useState(false)

  // "Explicar de memória": the note hidden behind a blank field. Its draft stays on the device, so
  // one left open (a reload, another screen) opens again with the note.
  const [explaining, setExplaining] = useState<{ initial: ExplainDraft | null } | null>(null)
  const article = useRef<HTMLElement>(null)
  const wasExplaining = useRef(false)
  const notePath = buffer.path
  const startExplain = useCallback(() => {
    // The note is saved first, so "Comparar" reads what was written.
    void buffer.flush()
    runtime.explainDrafts.load(notePath).then(
      (draft) => {
        setExplaining({ initial: draft })
      },
      () => {
        setExplaining({ initial: null })
      },
    )
  }, [buffer, notePath, runtime])
  useEffect(() => {
    let alive = true
    runtime.explainDrafts.load(notePath).then(
      (draft) => {
        if (alive && draft?.open === true) setExplaining({ initial: draft })
      },
      () => undefined,
    )
    return () => {
      alive = false
    }
  }, [notePath, runtime])
  useEffect(() => {
    const check = () => {
      if (runtime.takeExplain(notePath)) startExplain()
    }
    check()
    return runtime.subscribeExplain(check)
  }, [notePath, runtime, startExplain])
  // Back from the explanation, the keys go to the note's title, where the note starts again.
  useEffect(() => {
    if (explaining !== null) {
      wasExplaining.current = true
      return
    }
    if (!wasExplaining.current) return
    wasExplaining.current = false
    article.current?.querySelector<HTMLElement>('.note-title')?.focus()
  }, [explaining])

  // A conflict or a missing file is announced in the header; the editor stays where it is and
  // keeps taking the keys. Only saving waits for the choice.
  const status = view.status
  const comparing = comparingWanted && status.kind === 'conflict'
  let banner: ReactNode = null
  if (status.kind === 'conflict') {
    banner = (
      <ConflictBanner
        unsaved={view.unsaved}
        busy={busy}
        failure={failure}
        comparing={comparing}
        onCompare={setComparing}
        onKeepMine={() => {
          act(() => buffer.keepMine(), text.conflict.copyFailed)
        }}
        onTakeTheirs={() => {
          act(() => buffer.takeTheirs(), text.conflict.copyFailed)
        }}
        onKeepBoth={() => {
          act(async () => {
            const copy = await buffer.keepBoth()
            if (copy === null) return
            announce(text.notices.copyOpened(noteTitle(copy.path)), 'positive')
            open(copy.path)
          }, text.conflict.copyFailed)
        }}
      />
    )
  } else if (status.kind === 'missing' && view.unsaved) {
    banner = (
      <MissingBanner
        busy={busy}
        failure={failure}
        onSaveCopy={() => {
          act(async () => {
            const copy = await buffer.saveCopy()
            if (copy === null) return
            announce(text.notices.copyOpened(noteTitle(copy.path)), 'positive')
            open(copy.path)
          }, text.missing.copyFailed)
        }}
        onDiscard={() => {
          discarded(runtime.workspace.discard(view.path))
        }}
      />
    )
  }

  const body = (
    <>
      {status.kind === 'error' ? (
        <Notice
          tone="negative"
          role="alert"
          title={text.errors.title}
          action={
            <Button
              size="sm"
              onClick={() => {
                void buffer.flush()
              }}
            >
              {text.errors.retry}
            </Button>
          }
        >
          {text.errors.body(status.code)} {text.errors.kept}
        </Notice>
      ) : null}
      {status.kind === 'conflict' && comparing ? (
        <ConflictComparison mine={mine} theirs={status.theirs} subscribe={subscribeEdits} />
      ) : null}
      <NoteEditor
        buffer={buffer}
        context={context}
        title={title}
        autoFocus={focus}
        onEditor={handleEditor}
        faces={faces}
      />
    </>
  )

  return (
    <article
      ref={article}
      className="note"
      data-width={width.value}
      data-type={typed?.type}
      data-explaining={explaining === null ? undefined : ''}
      // The note's own faces; without them the device default on the page applies.
      data-title-face={chosen.title ?? undefined}
      data-text-face={chosen.text ?? undefined}
    >
      <NoteHeader
        path={view.path}
        title={title}
        headingRef={headingRef}
        // A typed note is linked to by its file name (an outline, a track): it is not renamed here.
        {...(typed === null ? { files } : {})}
        banner={banner}
        faces={faces}
        marker={marker}
        width={width}
        status={<SaveStatus view={view} />}
        keepsTitle={plain}
        dates={
          <NoteDates
            // The file's time as last read or written: it moves with each save.
            mtime={buffer.getState().note.stat.mtime}
            created={noteCreated(view.frontmatter, view.path)}
          />
        }
        {...(explaining === null ? { onExplain: startExplain } : {})}
      >
        <BacklinksToggle path={view.path} open={backlinksOpen} onToggle={onToggleBacklinks} />
        {/* The modules' controls (the note's graph): their code may come on demand. */}
        {runtime.tools.length === 0 ? null : (
          <Suspense fallback={null}>
            {runtime.tools.map(({ key, Tool }) => (
              <Tool key={key} path={view.path} />
            ))}
          </Suspense>
        )}
      </NoteHeader>
      {explaining === null ? null : (
        <ExplainView
          path={view.path}
          title={title}
          drafts={runtime.explainDrafts}
          initial={explaining.initial}
          keep={(written) => runtime.keepExplanation(view.path, written)}
          note={
            <NoteReader
              runtime={runtime}
              path={view.path}
              label={text.explain.noteLabel(title)}
              open={open}
              announce={announce}
              apple={apple}
            />
          }
          announce={announce}
          onClose={() => {
            setExplaining(null)
          }}
        />
      )}
      {/* Hidden, not taken away, while explaining: the editor keeps its place and its undo. */}
      <div className="note-content" hidden={explaining !== null}>
        {Accessory === undefined ? null : (
          <Accessory
            path={view.path}
            placement="top"
            open={open}
            frontmatter={view.frontmatter}
            setFrontmatter={setFrontmatter}
          />
        )}
        <div className="note-body">{body}</div>
        {Accessory === undefined ? null : (
          <Accessory
            path={view.path}
            placement="end"
            open={open}
            frontmatter={view.frontmatter}
            setFrontmatter={setFrontmatter}
          />
        )}
      </div>
    </article>
  )
}
