import { createContext, createElement, useContext, type ComponentType, type ReactNode } from 'react'
import type { LocalStore, VaultPath } from '@/platform/types'
import type { ThemeId } from '@/ui/themes'
import type {
  FocusSubject,
  CoreEvent,
  RecordResult,
  newActivityEvent,
  newAttemptEvent,
  newLessonDoneEvent,
  newMarkChangeEvent,
  newMarkEvent,
  newReviewEvent,
  newRoadmapNodeEvent,
  newStudiedEvent,
} from '@/vault'
import type { NoteViews } from './note-views'
import type { Place } from './places'

// What a module's screen asks of the app without knowing it: the status line, the event log, the
// notice shown while offline, the device, the notes' Markdown reader, the theme shown, and the pane
// the screen is drawn in. The shell provides them (src/app/module-host.tsx and the panes'
// workspace); the module reaches them by these hooks.

export type AnnouncementTone = 'positive' | 'negative'

export interface AnnouncementExtras {
  /** One action offered with the message (Desfazer); it ends the announcement. */
  action?: { label: string; run: () => void }
  /** A list behind a "details" button, for results that need more than one line. */
  details?: { title: string; items: string[] }
  /**
   * Waits for the message on the line to end instead of replacing it: for news that is not the
   * result of what the person just did (a level up, a badge), so it never hides that result.
   */
  wait?: boolean
  /** The message of a break (a focus session ended): never held, and what was held follows it. */
  ending?: boolean
}

/** Says something on the app's status line. */
export type Announce = (
  message: string,
  tone: AnnouncementTone,
  extras?: AnnouncementExtras,
) => void

/** The log's event constructors, as `record` hands them to the module (loaded on demand). */
export interface EventLogApi {
  newActivityEvent: typeof newActivityEvent
  newAttemptEvent: typeof newAttemptEvent
  newLessonDoneEvent: typeof newLessonDoneEvent
  newMarkChangeEvent: typeof newMarkChangeEvent
  newMarkEvent: typeof newMarkEvent
  newReviewEvent: typeof newReviewEvent
  newRoadmapNodeEvent: typeof newRoadmapNodeEvent
  newStudiedEvent: typeof newStudiedEvent
}

/**
 * A Markdown document as the notes read it: nodes with a type, attributes, children, text and
 * marks (ProseMirror's JSON). Only its shape is promised here; the notes own what it holds.
 */
export interface MarkdownNode {
  type?: string | undefined
  attrs?: Record<string, unknown> | undefined
  content?: MarkdownNode[] | undefined
  text?: string | undefined
  marks?: { type: string; attrs?: Record<string, unknown> | undefined }[] | undefined
}

export interface ModuleHost {
  announce: Announce
  /**
   * Records the event `make` builds for this device's id. An event that cannot reach the vault
   * waits on the device ('queued') and is written when a vault opens again.
   */
  record(make: (log: EventLogApi, device: string) => CoreEvent): Promise<RecordResult>
  /**
   * Records an `ext` event of the module's own kind '<module>.<name>', with `data` (JSON, at most
   * 8 KiB) as it is: for the module's own facts, which no event of the core holds. `name` must be
   * one of the module's `ext`; anything else, and a call from outside a module's screen or
   * provider, rejects with nothing written. Waits on the device as `record` does.
   */
  recordExt(name: string, data: unknown): Promise<RecordResult>
  /** The line that says a part of the app is not downloaded while offline; calls back when online. */
  OfflineHint: ComponentType<{ onOnline?: () => void }>
  /** What this device keeps outside the vault. A module uses keys of its own ('<id>-…'). */
  local: LocalStore
  /**
   * The notes' Markdown reader (a note's text to its document), loaded on demand: the first call
   * brings its code, the others reuse it. Rejects when the code cannot be loaded (offline).
   */
  markdown: () => Promise<(markdown: string) => MarkdownNode>
  /** The built-in theme shown now; with a theme the person created, the built-in of its scheme. */
  builtInTheme: () => ThemeId
  /**
   * Moves a folder of one of the module's `folders` to the vault's trash, as the notes do with a
   * folder: its open notes close and the panes that showed it leave. Nothing moves unless `ok`.
   *
   * Only a folder below one of the module's own top folders (never that folder itself), named in
   * the vault's form; anything else is refused ('failed') before the vault is touched. A screen
   * and a provider of a module get its own; any other part of the app moves nothing.
   */
  trash: (dir: VaultPath, label: string) => Promise<TrashOutcome>
  /** The notes' reader and writer, drawn by a module's screen; their code comes on demand. */
  notes: NoteViews
  /** ⌘ instead of Ctrl in the shortcuts a module shows (the app's keys, on an Apple device). */
  apple: boolean
  /**
   * The panes open now, each as its screen has it (`usePane`), whatever they show: for a
   * provider's commands that act on a pane from the palette ("Notas ao lado" of a course's pane).
   */
  panes: OpenPanes
  /** Light or dark, as shown now: for what only knows the two (a drawing's canvas). */
  scheme: ShownScheme
  /**
   * Runs the app's command whose shortcut this key press is, when one is available now, and says
   * whether it did: for a screen whose editor takes the keys (a canvas), so the palette, saving and
   * the sidebar answer there as everywhere else.
   */
  shortcut: (event: KeyboardEvent) => boolean
  /** What the notes show around a file on its own screen: its menu and the field that renames it. */
  files: FileChrome
  /** This device's id in the event log. */
  device: () => Promise<string>
  /**
   * What a focus session started now would be about: what the pane in focus shows, as its module
   * says (`ModuleDefinition.subjects`, the `subject` of a kind of file) or else as a note, with the
   * name it goes by. Null when the pane shows nothing that is a subject (a list, Início).
   */
  subjectHere: () => Promise<SubjectTopic | null>
  /** The name a subject goes by: its note's title, else its file's name, else its id. */
  subjectLabel: (subject: FocusSubject) => string
  /**
   * Where a link to a file of the vault leads, as the notes' links lead: a lesson on its course's
   * screen (as the catalog of lessons knows it now), any other file as its kind is shown.
   */
  linkPlace: (path: VaultPath) => Place
  /**
   * Changes after each event this page records, and once more a moment later: the index does not
   * report every change of the log (a focus session touches no note), so what shows the log's
   * facts reads them again on it. Absent: the module reads them again when the index changes only.
   */
  logChanges?: LogChanges
  /**
   * Whether this device says and shows what is worth celebrating (a new level, a badge):
   * Comemorações, in Leitura e visão. Read when asked. Absent: it does.
   */
  celebrations?: () => boolean
  /**
   * News the app holds for now: the Atenção mode holds what is not the result of what the person
   * just did until the next break. What waits for a break (a glow) waits with it. Absent: none is
   * ever held.
   */
  newsHold?: NewsHold
  /**
   * The window's arrangement, lent to a module that changes it for a while and gives it back (the
   * Atenção mode's Tela enxuta), and the quiet it may ask of the frame. Absent: the module leaves
   * the window as it is.
   */
  shell?: ShellPort
}

/**
 * The shell's own parts a module may change for a while: it reads how the window is arranged,
 * arranges it, asks the frame to keep quiet, and gives the keyboard back to the work. The shell
 * keeps every choice where it keeps it (the sidebar's on the device, the panes in their layout);
 * the module only says what to put where, and remembers by itself how it was.
 */
export interface ShellPort {
  /** How the window is arranged now: read when asked, a new object at each call. */
  read: () => ShellLayout
  /** Calls back when `read` may answer otherwise (a part arranged, the page in focus, a part known). */
  subscribe: (listener: () => void) => () => void
  /**
   * Arranges the parts given, each where the shell keeps it, and resolves once each is kept (the
   * sidebar's choice is saved on the device first). A part the window cannot take now is left as it
   * is: a maximized pane that is not the focused one among two or more open, the notes' backlinks
   * before the notes area is there.
   */
  arrange: (change: ShellLayoutChange) => Promise<void>
  /**
   * Asks the frame to keep quiet until the returned function is called (calling it again changes
   * nothing). The frame is quiet in each way while any module asks it so; a module that changes
   * what it asks takes the new quiet before letting go of the old, in one step, and the frame never
   * stops being quiet in between. Letting go of the last hold on news is a break: what was held
   * comes out once.
   */
  quiet: (request: ShellQuiet) => () => void
  /** Puts the keyboard back in the focused pane: where it was there last, else its title. */
  focusPane: () => void
}

/** The window's arrangement, as `ShellPort.read` tells it. */
export interface ShellLayout {
  sidebarCollapsed: boolean
  /** The notes' backlinks panel open; null until the notes area's code is there. */
  backlinksOpen: boolean | null
  /** The pane that fills the sheet; null when none. */
  maximized: string | null
  /** The focused pane's id. */
  focused: string
  /** The open panes' ids, in arrangement order. */
  panes: readonly string[]
  /** How many panes the window has room for side by side. */
  room: number
  /** The sidebar, or the menu bar across the top. */
  navigation: 'sidebar' | 'menubar'
  /** What the focused pane shows: a key that changes with it (its address), and its title. */
  page: { key: string; title: string }
}

/** The parts of the window a module may arrange; a part not given is left as it is. */
export interface ShellLayoutChange {
  sidebarCollapsed?: boolean
  backlinksOpen?: boolean
  /** The pane to fill the sheet with, or null for none. */
  maximized?: string | null
}

/** What a module asks the frame to keep quiet. */
export interface ShellQuiet {
  /** No numbers beside the areas (sidebar, menu bar, phone menu) nor the profile's level. */
  counts?: boolean
  /** The menu bar's row put away (with the menu bar's navigation). */
  menuBar?: boolean
  /**
   * News that is not the result of what the person just did waits for the next break (errors and
   * what offers an action never wait); `newsHold` tells it.
   */
  news?: boolean
}

/** Whether news is held now and how many breaks came so far, and a call when either changes. */
export interface NewsHold {
  holding: () => boolean
  breaks: () => number
  subscribe: (listener: () => void) => () => void
}

/** A number that changes when the event log may have changed, and a call when it does. */
export interface LogChanges {
  version: () => number
  subscribe: (listener: () => void) => () => void
}

/** What a focus session is about, and the name it goes by. */
export interface SubjectTopic {
  subject: FocusSubject
  label: string
}

/** Light or dark, as shown now, and a call when it changes (for `useSyncExternalStore`). */
export interface ShownScheme {
  get: () => 'light' | 'dark'
  subscribe: (listener: () => void) => () => void
}

/** The notes' parts for a file shown on a screen of its own (one of a module's `files`). */
export interface FileChrome {
  /**
   * "Mais ações" of the file: what the tree's menu does to it (Renomear, Mover, Excluir…), named
   * by `title`; Renomear calls `onRename`.
   */
  Menu: ComponentType<{ path: VaultPath; title: string; onRename: () => void }>
  /**
   * The field that renames the file in its title, starting from `title` (its name without the
   * extension, which the file keeps unless typed); `onDone` once it is renamed or the change is
   * given up.
   */
  Rename: ComponentType<{
    path: VaultPath
    title: string
    extension: string
    label: string
    className?: string
    onDone: () => void
  }>
}

/** The panes open now (hidden ones too), as each lends itself to its screen. */
export interface OpenPanes {
  /** Every pane open now, in no particular order; a new list when one changes. */
  list: () => readonly ModulePane[]
  /** Calls back when a pane opens, closes or lends something new (a new pane object). */
  subscribe: (listener: () => void) => () => void
}

/** How moving a folder to the trash ended; nothing moved unless `ok`. */
export type TrashOutcome = { ok: true } | { ok: false; reason: 'unsaved' | 'not-found' | 'failed' }

/** The pane a screen is drawn in. */
export interface ModulePane {
  id: string
  /**
   * Whether a pane fits beside this one: the window's room for panes, not the panes open now. A
   * new value comes with a new pane object when the window changes.
   */
  room: boolean
  /** Whether this pane has the focus now; read when asked. */
  focused(): boolean
  /**
   * Shows the place in this pane (the address follows only when this pane has the focus);
   * `beside`: the panes' own "open beside", relative to the pane that has the focus. A new pane is
   * opened beside it; with the most panes open, the other pane used last shows the place instead.
   * A note that is a tab of another pane is shown there, and that pane takes the focus; a note
   * that is a tab of the focused pane moves to the new pane, and the focused pane shows the tab
   * now active there, or the recent notes. A drawing, or a module's place only one pane may show
   * (`single`), that a pane shows already is focused there. `replace` does not apply. `stay`, with
   * `beside`: once it is shown, this pane takes the focus back.
   */
  go(place: Place, options?: { replace?: boolean; beside?: boolean; stay?: boolean }): void
  /**
   * Where the place is at hand: the id of a pane that shows it now (this one included; open,
   * even when the window hides it); else, for a note this pane keeps as a tab, this pane's id;
   * null when neither.
   */
  shownIn(place: Place): string | null
  /** Gives the focus to another pane that shows the place; false when no other pane does. */
  focusOther(place: Place): boolean
  /**
   * The notes beside this pane, while it shows a `lesson` or a `course` place (its module's
   * `placeOf`); null elsewhere. A new value comes with a new pane object when they change.
   */
  notes: PaneNotes | null
}

/** "Notas ao lado": the notes area in a pane beside a course's screen, as the panes keep it. */
export interface PaneNotes {
  /** The notes are this pane's companion (even behind a maximized pane or on a narrow window). */
  paired: boolean
  /** The two are drawn side by side now. */
  shown: boolean
  /** The side the notes are on; 'right' while not paired. */
  side: 'left' | 'right'
  /** Opens the notes beside this pane; with room for one pane only, goes to them. */
  open: () => void
  close: () => void
  /** This pane and the notes change sides. */
  swap: () => void
  /** Beside the notes, the screen's own side list is shown or folded (this device), and the change. */
  list: boolean
  setList: (shown: boolean) => void
}

const ModuleHostContext = createContext<ModuleHost | null>(null)
const ModulePaneContext = createContext<ModulePane | null>(null)

// Written without JSX: the kernel is plain TypeScript, read also by the build's own checks.
export function ModuleHostProvider({ host, children }: { host: ModuleHost; children: ReactNode }) {
  return createElement(ModuleHostContext, { value: host }, children)
}

export function ModulePaneProvider({ pane, children }: { pane: ModulePane; children: ReactNode }) {
  return createElement(ModulePaneContext, { value: pane }, children)
}

export function useModuleHost(): ModuleHost {
  const host = useContext(ModuleHostContext)
  if (host === null) throw new Error('useModuleHost needs the shell’s ModuleHostProvider above it')
  return host
}

export function usePane(): ModulePane {
  const pane = useContext(ModulePaneContext)
  if (pane === null) throw new Error('usePane needs a pane above it')
  return pane
}
