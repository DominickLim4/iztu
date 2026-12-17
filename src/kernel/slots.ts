import type { ComponentType } from 'react'
import type { VaultPath } from '@/platform/types'
import type { FocusSubject, FrontmatterValue, ReviewItem, VaultIndex } from '@/vault'
import type { Place } from './places'

// Slots: places where one part of the app shows what another part gives, without the two knowing
// each other. A slot is a map by key: the app fills some keys itself, and a module may add others
// in its definition (`slots`). The props of the slots the notes read live here, so a module can
// fill them without importing the notes.

/** A place filled by key with values of type `T`. */
export interface Slot<T> {
  readonly id: string
  /** Only carries `T` for the compiler; never set. */
  readonly __value?: T
}

export function defineSlot<T>(id: string): Slot<T> {
  return Object.freeze({ id })
}

/** A value a module puts in a slot under a key. */
export interface SlotContribution {
  slot: Slot<unknown>
  key: string
  value: unknown
}

/** Checks the value against the slot, then lets it go in a definition's list. */
export function contribute<T>(slot: Slot<T>, key: string, value: T): SlotContribution {
  return { slot, key, value }
}

// ---- the slots of the notes --------------------------------------------------------------------

export interface NoteAccessoryProps {
  path: VaultPath
  /** Above the text, under the title; or after the text. */
  placement: 'top' | 'end'
  /** Shows a note here, or beside this view with `beside`. */
  open: (path: VaultPath, options?: { beside?: boolean }) => void
  /** The note's frontmatter as it reads now, unsaved changes included; null without one. */
  frontmatter: string | null
  /**
   * Changes one key of the note's frontmatter (null removes it) as an edit saved with the note, by
   * the same pipeline as typing; false when the frontmatter cannot be edited that way.
   */
  setFrontmatter: (key: string, value: FrontmatterValue | null) => boolean
}

/** A fenced code block of a note, as handed to the component the app registered for its language. */
export interface FencedBlockSource {
  /** The fence's language word, as written (`quiz`). */
  language: string
  /** The text between the fences, as in the document. */
  source: string
}

export interface FencedBlockProps extends FencedBlockSource {
  /** The note the block is in. */
  path: VaultPath
  /** False when the block sits inside another block (a list item, a quote). */
  topLevel: boolean
  /** The blocks of the note before this one whose language has a component, in order. */
  earlier: readonly FencedBlockSource[]
  /**
   * Given while the note is editable: puts `source` in place of the block's text, as an edit of
   * the note (undone like any other). A component offers it to change the block by a form.
   */
  replaceSource?: (source: string) => void
}

/** A fenced block drawn by a component known only while the app runs (a plugin's). */
export interface LiveFencedBlockProps extends FencedBlockProps {
  /**
   * Gives the block up: it shows as code, with `reason` beside it, until its text or what draws
   * blocks changes. Called when the drawing did not come in time, failed or was refused.
   */
  showCode: (reason: string) => void
}

/**
 * Fenced blocks of languages that come and go while the app runs (a plugin's, drawn while it
 * runs). The notes ask it only for a language no module draws and that is not one they keep as
 * code (`@/kernel/code-fences`): it never takes a language from the app.
 */
export interface LiveFencedBlocks {
  /** Whether blocks of `language` are drawn now. */
  has(language: string): boolean
  /** Changes whenever what `has` answers may have changed. */
  version(): number
  subscribe(listener: () => void): () => void
  /** Draws one block; light, and stable for the life of the page. */
  Block: ComponentType<LiveFencedBlockProps>
}

/** Fenced blocks drawn by what runs, under one key per module. */
export const liveFencedBlockSlot: Slot<LiveFencedBlocks> = defineSlot('live-fenced-blocks')

/** A note whose frontmatter has a `type` (lesson, course, problem, track…) and a `title`. */
export interface TypedNote {
  type: string
  title: string
}

/** What a part of the app knows of typed notes; the notes ask, and listen for changes. */
export interface TypedNotes {
  /** The type and title of the note at `path`, or null for a plain note (or one not known yet). */
  get(path: VaultPath): TypedNote | null
  /** Changes whenever what `get` answers may have changed. */
  version(): number
  subscribe(listener: () => void): () => void
}

/** A component shown with notes of a frontmatter type, by type. */
export const noteAccessorySlot: Slot<ComponentType<NoteAccessoryProps>> =
  defineSlot('note-accessory')

export interface NoteToolProps {
  /** The note shown. */
  path: VaultPath
}

/**
 * A small control a module adds to the header of every note, after the count of its backlinks (a
 * button that shows the note's graph), under a key of its own ('<module>' or '<module>-<name>'),
 * in the order of the list. Light, as the definition is: what is heavy comes on demand inside it.
 */
export const noteToolSlot: Slot<ComponentType<NoteToolProps>> = defineSlot('note-tool')

/** A component that draws a fenced block, by the fence's language. */
export const fencedBlockSlot: Slot<ComponentType<FencedBlockProps>> = defineSlot('fenced-block')

/**
 * What a module knows of the notes of one frontmatter type, by type. The key is the type: the app
 * drops an answer of any other type, so a module speaks only for its own notes. The app's catalogs
 * answer first, then the modules in the order of the list.
 *
 * The value lives in the module's definition, so it is stable and light: the module feeds it from
 * its own provider (which reaches the index through the session) and empties it when the provider
 * unmounts or the vault closes. A note a module types is treated as typed notes are: shown by the
 * title it gives, and not renamed nor moved from the note's header.
 */
export const typedNotesSlot: Slot<TypedNotes> = defineSlot('typed-notes')

// ---- the day's tasks ---------------------------------------------------------------------------

/**
 * The tasks of the day, for what the shell shows of them outside their area: the block "Para hoje"
 * of Início and the tick in the strip of the Atenção mode.
 *
 * The value lives in the module's definition, so it is stable: `Capture` and `List` are drawn inside
 * the shell, below the module's provider, and read it; `toggle` reaches the module's writer through
 * a store of the module and answers false while its provider is not mounted.
 */
export interface DayTasks {
  /** The capture field of Início (due today). */
  Capture: ComponentType
  /** Today's tasks, tickable in place, or the state standing for them. */
  List: ComponentType
  /** Where "Todas as tarefas" leads. */
  all: Place
  /**
   * Ticks or unticks a task by the module's writer; true once it is saved. The task is one the
   * module itself listed (its own query's answer): the kernel hands it back without reading it.
   */
  toggle(task: DayTask, checked: boolean): Promise<boolean>
}

/**
 * A task as the module that gives the day's tasks lists it: opaque to the kernel and the shell,
 * which only pass it from the module's list back to the module's `toggle`.
 */
export type DayTask = object

/**
 * The day's tasks, under the key `today` (the block of Início of that id). Without it, Início shows
 * no block "Para hoje" nor capture, as with the area hidden, and the strip ticks nothing.
 */
export const dayTasksSlot: Slot<DayTasks> = defineSlot('day-tasks')

// ---- the focus timer ---------------------------------------------------------------------------

/** A focus session running now, as the parts of the app outside the timer see it. */
export interface RunningFocus {
  /** The session's id: Estudar agora ends only the session it started. */
  id: string
  /** Focused time so far, pauses left out. */
  elapsedMs: number
  /** Time left to its planned end. */
  remainingMs: number
  plannedMs: number
  /** Counts up, with no planned end. */
  countUp: boolean
  paused: boolean
}

/**
 * The focus timer, for what other parts of the app do with it: Estudar agora starts a session
 * that counts up and ends it; the strip of the Atenção mode shows its clock.
 *
 * The value lives in the module's definition, so it is stable: it reaches the module's timer
 * through a store of the module, and has nothing running while the module's provider is not
 * mounted or the timer's code has not come.
 */
export interface FocusTimer {
  /**
   * The session running now, as of the timer's last tick or change: the same object until it
   * changes. Null when none runs, and until the timer's code has come.
   */
  running(): RunningFocus | null
  /** Calls back when `running` may have changed (each tick while a session runs). */
  subscribe(listener: () => void): () => void
  /**
   * Starts a session that counts up (no planned end) about `subject`, when none runs: the id of
   * the session started, or null when one runs already, the timer's code has not come, or it
   * could not start.
   */
  startCountingUp(subject?: FocusSubject): Promise<string | null>
  /** Ends the session running now: recorded when long enough, discarded otherwise. */
  stop(): Promise<void>
}

/**
 * The focus timer, under the key `timer`. Without it, Estudar agora starts no session and the
 * strip of the Atenção mode shows no clock.
 */
export const focusTimerSlot: Slot<FocusTimer> = defineSlot('focus-timer')

// ---- the reviews of the day --------------------------------------------------------------------

/** What waits in the review queue today, as the parts of the app outside Revisão read it. */
export interface ReviewToday {
  /** Items due by the end of today: cards and problems to redo, most overdue first. */
  due: readonly ReviewItem[]
  /** New cards that may come today. */
  fresh: number
  /** Reviews done today so far, on any device. */
  doneToday: number
  /** Whether a session started now has something to show (an item ahead of its step counts). */
  ready: boolean
}

/**
 * Revisão, for what other parts of the app do with it: Estudar agora plans its reviews' step with
 * today's queue, sends the person there with a session started at once and knows when they are
 * there; Início counts the reviews of the day and offers to start them.
 *
 * The value lives in the module's definition, so it is stable and light: `today` asks the index
 * (the queue is made in the index's worker) and brings nothing of Revisão's screens.
 */
export interface ReviewService {
  /**
   * The reviews to do today (due items and new cards), the number the navigation and Início state;
   * read from the queue the index makes in its worker, with no other code loaded.
   */
  count(index: VaultIndex): Promise<number>
  /** Today's queue, read from the open vault's index now; rejects when the index cannot answer. */
  today(index: VaultIndex): Promise<ReviewToday>
  /** Where the queue is; with `start`, a session begins there at once. */
  place(start: boolean): Place
  /** Whether `place` is Revisão (the queue or a session). */
  shows(place: Place): boolean
}

/**
 * Revisão, under the key `queue`. Without it, Estudar agora plans no reviews' step and Início shows
 * no reviews, as with the area hidden.
 */
export const reviewSlot: Slot<ReviewService> = defineSlot('review-service')

// ---- Tela enxuta -------------------------------------------------------------------------------

/** A side list a screen shows beside its content, as Tela enxuta folds it and gives it back. */
export interface LeanFold {
  /** Whether it is folded now; null while the device's choice is not read. */
  folded(): boolean | null
  fold(folded: boolean): void
}

/**
 * A side list the Tela enxuta folds and gives back as it was, under a key of the module. Turning
 * the mode on folds each one and remembers how it was; turning it off unfolds it again unless the
 * person changed it meanwhile. The value lives in the module's definition, so it is stable: it
 * reaches the module's own store, and answers null while that store is not read.
 */
export const leanFoldSlot: Slot<LeanFold> = defineSlot('lean-fold')

// ---- what Revisão shows of a module's own -------------------------------------------------------

/** One thing of a module's own the person got wrong, as Revisão lists it. */
export interface RevisitItem {
  /** Unique among the group's items. */
  key: string
  /** What it is, in a line (a question's statement, cut short by the module). */
  title: string
  /** A second, quieter line (where it came from); none when absent. */
  detail?: string
}

/** A group of things to see again, as read now. */
export interface RevisitGroup {
  /** The group's heading ("Do treino para entrevistas"). */
  label: string
  /** The name of the way there ("Rever no treino"). */
  action: string
  /** Most recent first. */
  items: readonly RevisitItem[]
}

/**
 * What a module offers to see again in Revisão: the things the person got wrong in its area, which
 * do not live in the review queue (they are not cards nor problems). Revisão lists them in a group
 * of their own, under the queue, with one way to see them again (the module's own screen).
 *
 * The value lives in the module's definition, so it is stable and light: only `place` and `read`,
 * which asks the index and loads the module's own code (its texts too) on demand.
 */
export interface Revisits {
  /** Where they are seen again, all in one round. */
  place: Place
  /**
   * The group now: read when Revisão shows and again when the index changes; null (or no items)
   * for nothing to see again. Rejects when it cannot tell; Revisão then leaves the group out.
   */
  read(index: VaultIndex): Promise<RevisitGroup | null>
}

/** What modules offer to see again in Revisão, by a key of the module. */
export const revisitSlot: Slot<Revisits> = defineSlot('revisit')

// ---- what Perfil shows of a module's own -------------------------------------------------------

/** A number of a module as Perfil shows it now: a tile with its icon, label and one line. */
export interface ProfileFactValue {
  label: string
  Icon: ComponentType<{ 'aria-hidden'?: boolean | 'true' }>
  value: number
  /** How the number reads ("2 h 30 min"); the number as it is when absent. */
  format?: (value: number) => string
  /** One line under it (what it adds up). */
  detail: string
}

/**
 * A number a module adds to Perfil's own ("Seus números"), counted from the open vault's index
 * when Perfil shows. Light, in the definition: `read` loads the module's own code (its texts and
 * icon too) on demand.
 */
export interface ProfileFact {
  /** Null for nothing to show (the tile is left out); rejects when it cannot tell (left out too). */
  read(index: VaultIndex): Promise<ProfileFactValue | null>
}

/** The numbers modules add to Perfil, by a key of the module. */
export const profileFactSlot: Slot<ProfileFact> = defineSlot('profile-fact')

// ---- the tabs of a pane ------------------------------------------------------------------------

/** Text waiting to be saved ('unsaved'), or something that needs a decision ('alert'). */
export type PaneTabState = 'unsaved' | 'alert'

/** One tab of a pane, as the shell draws it in the pane's strip of tabs. */
export interface PaneTab {
  /** The tab's own key among the source's tabs (a note's path); stable while the tab is open. */
  key: string
  /** What the tab says. */
  title: string
  /** Where it leads: the tab is the selected one while its pane shows this place. */
  place: Place
  /** A longer description, for the pointer (the note's path). */
  hint?: string
  state?: PaneTabState
}

/** The link at the start of the strip to a source's own list (the recent notes). */
export interface PaneTabsHome {
  /** Names the link, which shows only its icon. */
  label: string
  /** The address of the list: where the link leads, and where a pane whose last tab closed goes. */
  href(): string
  Icon: ComponentType<{ 'aria-hidden': 'true' }>
}

/**
 * What a part of the app keeps open as tabs, pane by pane. The shell draws them in one strip above
 * whatever each pane shows, so a tab stays there while its pane goes to another area, until it is
 * closed by hand; no tab is the selected one while the pane shows something that is not a tab.
 *
 * The value is stable for as long as the app runs (it lives in the definition, or in a host of the
 * app): it reads its own state, which may come on demand.
 */
export interface PaneTabs {
  /** The tabs of the pane `pane`, in order: the same array until they change. */
  tabs(pane: string): readonly PaneTab[]
  /** Calls back when the tabs of any pane may have changed. */
  subscribe(listener: () => void): () => void
  /**
   * Closes tabs of the pane, each saved first. Resolves with the keys kept open because what they
   * hold could not be saved (a conflict, a missing file, a storage error): the shell asks before it
   * calls `discard` on them. Nothing unsaved is ever dropped here.
   */
  close(pane: string, keys: readonly string[]): Promise<readonly string[]>
  /** Closes tabs of the pane, dropping what they could not save (asked first by the shell). */
  discard(pane: string, keys: readonly string[]): Promise<void>
  /** Moves a tab of the pane to position `to` among this source's tabs of the pane. */
  move?(pane: string, key: string, to: number): void
  /**
   * Takes a tab of another pane into `pane`, at position `at` among this source's tabs there (a tab
   * dragged from one pane's strip to another's); the shell then shows it there.
   */
  adopt?(pane: string, key: string, at: number): Promise<void>
  home?: PaneTabsHome
}

/**
 * Tabs of the panes, by source: the app keeps `notes` (the open notes), and a module may add its
 * own under keys of its own. The shell draws every source's tabs in one strip per pane, the app's
 * first and then the modules' in the order of the list, and never names a source.
 */
export const paneTabsSlot: Slot<PaneTabs> = defineSlot('pane-tabs')

// ---- the shell ---------------------------------------------------------------------------------

/**
 * The places of the shell a module may draw in outside its own screen, in the order of the window:
 * the end of the top bar (before the guide's button), the strip over the panes, the floating dock
 * (after the command palette) and an overlay over the window (after the dock).
 */
export const SHELL_PLACES = ['topbar', 'strip', 'dock', 'overlay'] as const
export type ShellPlace = (typeof SHELL_PLACES)[number]

/** What a module draws in a place of the shell. */
export interface ShellPiece {
  place: ShellPlace
  /** Its place among the pieces of `place`, lowest first; one piece per order in a place. */
  order: number
  /**
   * Drawn by the shell inside the module's provider, once: never mounted again by navigation, a
   * change of pane, of theme or of the sidebar (a player's frame would reload). `className` is the
   * look the shell gives the segments of the place (the top bar's), absent elsewhere. Light, as
   * the definition is: what is heavy comes on demand inside it.
   */
  Piece: ComponentType<{ className?: string }>
}

/**
 * What a module draws in the shell, under keys of its own ('<module>' or '<module>-<name>'). The
 * registry refuses a place the shell does not have and two pieces at one order of a place, and
 * hands each place its pieces by order (`registry.shell(place)`).
 */
export const shellSlot: Slot<ShellPiece> = defineSlot('shell')
