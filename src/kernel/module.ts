import type { ComponentType, MouseEvent, ReactNode, Ref } from 'react'
import type { VaultFS, VaultPath } from '@/platform/types'
import type { FocusSubject, VaultIndex } from '@/vault'
import type { MenuBarEntry, MenuBarItem } from '@/ui/menu-bar-entries'
import type { Command } from './commands'
import type { CoursePlace, Place } from './places'
import type { SlotContribution } from './slots'
import type { ModuleStart } from './start'
import type { AreaFinding, CatalogEntry, StudyField } from '@/vault'

// The module contract: what a module declares, in a light `module.ts` of its own, so the shell can
// read the declarations instead of knowing each module. The declaration never imports the module's
// screen: `route.load` brings it on demand, from inside the module's folder.

/** The groups of the navigation, in the order the app shows them. */
export const NAV_GROUP_IDS = ['today', 'library', 'practice', 'writing'] as const
export type NavGroupId = (typeof NAV_GROUP_IDS)[number]

export type ModuleIcon = ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' }>

/** How a module reads and writes its own URLs, below its segment. `L` is its location. */
export interface ModuleLocation<L> {
  /** The first segment of the module's URLs ('leituras'); the id when absent. */
  slug?: string
  /** Never throws: anything invalid gives the module's default location. */
  parse(path: readonly string[], query: string): L
  /**
   * The address of a location: path segments (not encoded) and the part after '?' (as written).
   * Reading it back gives the same location, so the address the shell writes is stable.
   */
  format(location: L): { path: readonly string[]; query: string }
  /** The key of the palette's recent entry for this location; null keeps it out of the recents. */
  recentKey?(location: L): string | null
  /** Whether the module's guide may start by itself here; the default is the empty path. */
  startsTour?(location: L): boolean
  /**
   * The module's location that shows this file of one of its `folders`; null (or absent) when the
   * module does not show it, and the app shows the file as its kind (a note in the notes).
   */
  ofPath?(path: VaultPath): L | null
  /**
   * The note this location is about (a problem's statement), the inverse of `ofPath`; null (or
   * absent) when it is about none. The focus timer and the comparison of places read it.
   */
  pathOf?(location: L): VaultPath | null
  /**
   * The module's location for a lesson or a course whose folder is in one of its `folders`; null
   * (or absent) when it shows none, and the app shows the place as it does a course of its own.
   */
  ofPlace?(place: CoursePlace): L | null
  /**
   * The lesson or the course this location shows, the inverse of `ofPlace`; null (or absent) when
   * it shows none. The app treats a screen that shows one as a course's screen, whoever draws it:
   * the notes open beside it, its pane goes to the module's first screen when the course's folder
   * is deleted, the focus timer and Estudar agora know the lesson on it.
   */
  placeOf?(location: L): CoursePlace | null
  /**
   * The title of a pane at this location (its header, the label of its region, the pane
   * switcher); the module's label when absent or null.
   */
  title?(location: L): string | null
  /**
   * Whether only one pane may show this location (an editor): asking for it while another pane
   * shows it gives that pane the focus instead.
   */
  single?(location: L): boolean
  /**
   * The location whose screen this one shows: locations with the same screen are one screen, which
   * stays mounted (its scroll, its focus, no entrance) while a pane goes from one to another. Each
   * location is its own screen when absent.
   */
  screen?(location: L): L
  /**
   * The file of one of the module's `files` kinds this location shows (edits); null (or absent)
   * when it shows none. Required with `files`. The app treats a pane on it as a file's: it belongs
   * to the area of the file's folder (Notas, unless a module or an area keeps the folder), stands
   * beside a course as the notes do, goes back to the notes when the file goes to the trash,
   * follows the file when it is renamed or moved, and is the file's place (`{ name: 'file' }`) to
   * whoever asks what a pane shows.
   */
  fileOf?(location: L): VaultPath | null
}

export interface ScreenProps<L> {
  location: L
  headingRef: Ref<HTMLHeadingElement>
  apple: boolean
  paneChrome?: ReactNode
}

export interface ModuleRoute<L> {
  location: ModuleLocation<L>
  load(): Promise<{ Screen: ComponentType<ScreenProps<L>> }>
  texts: { loading: string; loadFailed: string }
  /**
   * Whether the screen's top strip is the pane's header at this location: the pane's controls then
   * come to the screen in `paneChrome` (and to the pane's waiting screen) instead of a strip above.
   */
  ownsHeader?(location: L): boolean
}

export interface CommandContext<L> {
  /** This module's location in the focused pane, when the pane shows this module. */
  here(): L | null
}

export interface CommandSpec<L> extends Omit<Command, 'group' | 'run'> {
  /**
   * 'navigation' puts it under "Navegação", 'notes' under "Notas" (a command that makes a file the
   * notes list, as "Novo desenho"); otherwise it goes under the module's label.
   */
  group?: 'navigation' | 'notes'
  /**
   * Hidden from the palette and from "Novo" while the module's area is hidden (for a module with
   * `files` and no `nav`, Notas).
   */
  area?: boolean
  run(context: CommandContext<L>): void | Promise<void>
}

/** An item of "Novo": in one of its three sections, at its order there (the app's at 10, 20, …). */
export interface CreateEntry {
  /** One of the module's own commands. */
  command: string
  label: string
  section: 0 | 1 | 2
  order: number
  /** The module's icon in the navigation when absent. */
  icon?: ModuleIcon
  /**
   * What it makes, as Início's guide names it in its step on "Novo" ("uma tarefa"), in the order
   * "Novo" lists the items; without it, the guide does not name it.
   */
  thing?: string
}

/** What a module's menu in the menu bar is made with. */
export interface ModuleMenuContext<L> {
  /** The module's location on screen (the pane in focus); null when another area is. */
  here: L | null
  /** An item that goes to `location`, marked current when that is the place on screen. */
  item(id: string, label: string, location: L): MenuBarItem
  /**
   * `items` cut to what a menu shows of a long list, then a separator ('<id>-sep-all') and "Ver
   * todos (N)…" ('<id>-all'), which goes to `all`; `items` as they are when they fit.
   */
  capped(id: string, items: readonly MenuBarEntry[], all: L): readonly MenuBarEntry[]
  /**
   * The module's quiet number in the navigation (its `nav.count`), as read last: what the menu can
   * say while its own reading is on its way. Null until it was read, when it failed, or without one.
   */
  count: number | null
}

/** Where a module's menu reads its facts from, in the background. */
export interface ModuleMenuSource {
  /** The open vault's files. */
  fs: VaultFS
  /** The open vault's index, the one the session gives the features. */
  index: VaultIndex
}

/**
 * A module's menu in the menu bar: its code comes when the bar is shown, never with the module.
 * `D` is what it reads in the background to list (labels, the latest items), if anything.
 */
export interface ModuleMenu<L, D = undefined> {
  /**
   * Read in the background once the menu's code arrives while the bar is shown, and again (a few
   * seconds later) when something changes in one of the module's `folders`; never when it opens.
   */
  read?(source: ModuleMenuSource): Promise<D>
  /** `read` also runs again when the event log changes (an attempt changes what is recent). */
  log?: true
  /**
   * `read` runs again (a few seconds later) after a change in any folder of the vault, not only in
   * the module's `folders`: for what is written anywhere (the tasks of every note).
   */
  anywhere?: true
  /**
   * What the menu lists, made each time it opens; nothing is read here. `data`: what `read` gave
   * last; null until a read succeeds, and without `read`.
   */
  entries(context: ModuleMenuContext<L>, data: D | null): readonly MenuBarEntry[]
}

/**
 * A quiet number beside the module's area in the navigation (and on its top item in the menu bar):
 * what waits for the person today. Read in the background while a vault is open: at once; a few
 * seconds after a change of the index (in the module's `folders`, or in any folder with
 * `anywhere`); at once when the event log changes, with `log`; and when the day turns. Zero,
 * unknown and a failed read show nothing.
 */
export interface ModuleCount {
  read(source: ModuleMenuSource, today: string): Promise<number>
  /** What the number adds to the area's name for a screen reader: "3 tarefas para hoje". */
  spoken(count: number): string
  log?: true
  anywhere?: true
}

/**
 * What a module mounts around the shell while a vault is open: state its screen, its commands and
 * the modules after it read. The shell's own hosts sit outside, so they never read it. `S` is what
 * its `start` makes before the app's first render, which only this provider is handed.
 */
export interface ModuleProvider<S = unknown> {
  /** Imported with the definition, so it stays light: the area's heavy code loads inside it. */
  Provider: ComponentType<{ children: ReactNode; start: S }>
  /** Modules whose provider this one reads: each must come before this module in the list. */
  needs?: readonly string[]
  /**
   * What the module makes before the app's first render (see ./start): handed to `Provider` as
   * `start`, and to no other part of the app. Without it, `start` is undefined.
   */
  start?: ModuleStart<S>
}

/**
 * Declares a provider with a start, checking the two against one type `S`, for a definition. The
 * one place `S` is erased: the app hands a provider only what its own `start` made (see
 * makeModuleStarts), never another module's, so the value always meets the type it was made as.
 */
export function defineProvider<S>(provider: ModuleProvider<S>): ModuleProvider {
  return provider as unknown as ModuleProvider
}

export interface TourStep {
  title: string
  text: string
  target: string | null
  optional?: boolean
}

/** The guide of one of a module's screens, in place of the module's own guide there. */
export interface ScreenTour<L> {
  /** Kept in the device's list of guides seen; in the namespace of the areas' ids. */
  id: string
  /** The area's name in the guide's header ("Curso"). */
  area: string
  steps: readonly TourStep[]
  /** Whether this is the guide at `location`, instead of the module's. */
  at(location: L): boolean
}

/**
 * The words of one kind of finding in Saúde dos dados: its section's heading, a count of its
 * findings ("1 leitura com problema", "2 leituras com problema"), what the section lists and why
 * it matters, and what a finding's row says under its name.
 */
export interface HealthKindTexts {
  title: string
  one: string
  many: string
  about: string
  /** The parts of a finding's line, one per thing to say; `finding` is of this kind. */
  details(finding: AreaFinding): readonly string[]
  /**
   * Where a finding of this kind opens; without it, the thing at its path as the module keeping its
   * folder shows it (`item`).
   */
  place?(finding: AreaFinding): Place
}

/** The texts of the kinds of finding a module reports, by kind. */
export interface ModuleHealth {
  kinds: Readonly<Record<string, HealthKindTexts>>
}

/**
 * One kind of the things a module's domain part lists in the catalog (its contribution's
 * `catalog`, in src/vault/contrib): how the palette shows one found by name, and where it opens.
 */
export interface CatalogKindSpec {
  /** What one is called, beside its name ("Problema"). */
  label: string
  icon: ModuleIcon
  /** Where one opens, from the palette (its recent key is that of the place's screen). */
  place(entry: CatalogEntry): Place
  /**
   * The type of typed note its file is (a problem's statement is a 'problem'), when it is one: the
   * notes show the file by the entry's title and keep its header from renaming or moving it, and
   * the focus timer names a session on it so. Without it, its file is a plain note.
   */
  note?: string
}

export interface ModuleDefinition<L = unknown> {
  /** Also the area id in the vault's navigation layout: `^[a-z][a-z0-9-]{0,39}$`. */
  id: string
  label: string
  route?: ModuleRoute<L>
  /** Mounted around the shell, in list order (the first outermost). */
  provider?: ModuleProvider
  nav?: {
    group: NavGroupId
    order: number
    icon: ModuleIcon
    /**
     * Its balloon in the opening shown once after a vault is created: at `order` among the app's
     * (10, 20, …), saying in a line what the area is for. Without it, the opening leaves it out.
     */
    opening?: { order: number; text: string }
    /**
     * How the opening's "Quais áreas você quer usar?" lists it: `text`, what the area is for in a
     * line, for an area with no balloon (one with a balloon says its balloon's line); `offFor`, the
     * answers to "O que você estuda?" that leave it unmarked there (marked for any other answer).
     * Without it, it is listed marked, with its balloon's line or none.
     */
    setup?: { text?: string; offFor?: readonly StudyField[] }
    count?: ModuleCount
  }
  /** Its menu in the menu bar, loaded when the bar is shown; without it, one item to the area. */
  menu?: () => Promise<{ menu: ModuleMenu<L, unknown> }>
  /**
   * What Saúde dos dados says of the kinds of finding the module's domain part reports (its
   * `health.kinds` in src/vault/contrib), loaded with the screen.
   */
  health?: () => Promise<{ health: ModuleHealth }>
  commands?: readonly CommandSpec<L>[]
  create?: readonly CreateEntry[]
  tour?: { steps: readonly TourStep[] }
  /**
   * Guides of some of its screens, each where its `at` says (the first that does); the module's
   * `tour` elsewhere. Whether one starts by itself is still the location's `startsTour`.
   */
  tours?: readonly ScreenTour<L>[]
  /** Sections the module adds to Configurações, each a tab among the app's. */
  settingsSections?: readonly SettingsSectionSpec[]
  /** Rows the module adds to sections of Configurações: the app's, or one a module adds. */
  settings?: readonly SettingsRowSpec[]
  /** Blocks the module adds to Início. */
  home?: readonly HomeBlockSpec[]
  /** Steps the module adds to Início's first steps, shown after a vault is created on a device. */
  firstSteps?: readonly FirstStepSpec[]
  /** What the module adds to Início's greeting: what waits today in its area, counted. */
  greeting?: readonly GreetingPartSpec[]
  /** What the module puts in the app's slots (a note accessory, a fenced block…), by key. */
  slots?: readonly SlotContribution[]
  /** Top folders of the vault that are this module's: a file inside one is shown under its area. */
  folders?: readonly string[]
  /**
   * The kinds of `ext` event the module writes in the event log, by the name after '<id>.' (its
   * `ModuleHost.recordExt`): a-z first, a-z, 0-9 or '-', at most 40, each once. The log writes an
   * `ext` of no other kind. Never change once released: the log keeps them. Its domain part (in
   * src/vault/contrib) reads them back.
   */
  ext?: readonly string[]
  /**
   * The kinds of the things its domain part lists in the catalog, by kind (the entries' `kind`):
   * each its own, none the app shows itself (a note).
   */
  catalog?: Readonly<Record<string, CatalogKindSpec>>
  /**
   * Kinds of file the module opens and edits, by extension, wherever they live in the vault (a
   * drawing among the notes). Needs a route whose location says its file (`fileOf`). Without `nav`,
   * the module's area is the notes' (its files are listed there): its commands with `area` are
   * hidden with Notas.
   */
  files?: readonly FileKindSpec<L>[]
  /**
   * What a focus session started on one of the module's things is about (a problem, a lesson): at
   * its places, and on the notes of its `folders` shown in the notes.
   */
  subjects?: SubjectSpec<L>
  /**
   * For a module with no place in the navigation (no `nav`): the area its screens belong to, which
   * the shell marks while one is shown and whose name its panes go by when its places give none.
   * One of the app's areas the app lends (`ReservedNames.parentAreas`: Início, for Estudar agora)
   * or the id of a module of the set with `nav`. Without it, the module is an area of its own that
   * no navigation lists.
   */
  parent?: string
  /**
   * Its way in outside the navigation's groups, for a module with no place in the navigation (no
   * `nav`): one link the shell draws at the foot of the sidebar, at the end of the menu bar's row
   * and at the foot of the phone's menu, leading to the module's first place. One module of the set
   * at most has one.
   */
  entry?: EntrySpec
}

/**
 * A module's way in outside the navigation's groups (Perfil's chip). The shell says where it leads
 * and whether the module's place is the one shown; the entry draws the link with them.
 */
export interface EntrySpec {
  /**
   * The link, drawn by the shell from the first screen on: light, imported with the definition (what
   * is heavy comes later, inside it). Rendered inside the module's provider, when it has one.
   */
  Entry: ComponentType<EntryProps>
}

export interface EntryProps {
  /** The address of the module's first place. */
  href: string
  /**
   * Whether the pane in focus shows one of the module's places: the link is then the page shown
   * (`aria-current="page"`).
   */
  current: boolean
  /** Told on a click, before the link is followed (the phone's menu closes). */
  onNavigate?: (event: MouseEvent<HTMLAnchorElement>) => void
}

/**
 * What a focus session is about when the pane in focus shows one of a module's things, as the log
 * keeps it: a kind of the module's own, and the thing's id, else its path. The app asks it when a
 * session starts (from the top bar or the palette) and names the subject by its note's title, else
 * its file's name. A plain note, and a place the module gives no subject, are the app's: the note
 * the place is about (`pathOf`), as a note.
 */
export interface SubjectSpec<L> {
  /**
   * The kinds it gives, of its own: none the app gives itself ('note'), none another module gives
   * (the `subject` of one of its `files` counts as its module's). A subject of another kind it
   * answers is dropped, as if it had answered none.
   */
  kinds: readonly FocusSubject['kind'][]
  /**
   * At one of its locations; null for none of its own. `index` is the open vault's, null while it
   * is not ready. A failure counts as none.
   */
  at?(location: L, index: VaultIndex | null): Promise<FocusSubject | null>
  /** A note of one of its `folders`, shown in the notes; null when it is a plain note. */
  note?(path: VaultPath, index: VaultIndex | null): Promise<FocusSubject | null>
}

/** What a note shows of an embedded file a module draws (a drawing's picture). */
export interface FilePreview {
  element: HTMLElement
  destroy(): void
}

/**
 * A kind of file a module owns: its files may live in any folder of the vault, and the tree of
 * files lists them with the kind's icon (in the notes view, without the extension, as notes are).
 * Opening one, from the tree, a link, an address or a place (`{ name: 'file' }`), shows the
 * module's location `open(path)`; a pane on it is the file's (see `ModuleLocation.fileOf`), and
 * only one pane shows it when the location says so (`single`: one editor per file).
 */
export interface FileKindSpec<L> {
  /**
   * '.excalidraw': a dot and a lower-case name, matched in any case against the end of a file's
   * name; never the app's own ('.md'), never another module's. Never changes once released: the
   * files in the vault keep it.
   */
  extension: string
  /** What one is called ("Desenho"). */
  label: string
  /** Its icon in the tree of files. */
  icon: ModuleIcon
  /** The module's location that shows the file at `path`. */
  open(path: VaultPath): L
  /**
   * Creating an empty one: `here` is the tree's item for it on a folder ("Novo desenho aqui"), and
   * `make` creates it in `dir` (null: where the module keeps new ones) and gives its path, or
   * rejects when it could not, which the tree says with `failed`. Without it, the tree offers none.
   */
  create?: { here: string; failed: string; make(dir: VaultPath | null): Promise<VaultPath> }
  /**
   * What a note shows of an embedded file of this kind: drawn at once and filled in when the
   * module's code arrives; null for none (the note shows its chip). Light: it runs in the notes.
   */
  preview?(path: VaultPath, label: string): FilePreview | null
  /**
   * The focus timer's subject for a file of this kind in the focused pane, as the log keeps it
   * ('drawing'): a kind of the module's own, as its `subjects` are. Without it, a session there has
   * no subject.
   */
  subject?: FocusSubject['kind']
}

/**
 * A module whose location type is no longer known: what lists, the registry and the shell hold.
 * Only `defineModule` makes one.
 */
export type AnyModule = ModuleDefinition

/**
 * Declares a module, checking its parts against one location type `L`, and gives it to the lists.
 *
 * This is the single place where `L` is erased. `ModuleDefinition<L>` is invariant in `L` (`parse`
 * gives one, `format`, the screen and the commands take one), so a definition for a particular `L`
 * is not a `ModuleDefinition<unknown>` to the compiler. Erasing is sound because of the invariant
 * every consumer keeps: a location only travels from a module's own `parse` (or `here`) back into
 * the same module's `format`, `recentKey`, `startsTour`, `Screen` or command, never into another
 * module's.
 */
export function defineModule<L>(definition: ModuleDefinition<L>): AnyModule {
  return definition as unknown as AnyModule
}

/** The first segment of the module's URLs, or null when it has no route. */
export function moduleSlug(definition: AnyModule): string | null {
  if (definition.route === undefined) return null
  return definition.route.location.slug ?? definition.id
}

/** The app's own sections of Configurações, in the order of their tabs (at 10, 20, 30…). */
export const SETTINGS_SECTION_IDS = [
  'aparencia',
  'acessibilidade',
  'revisao',
  'dados',
  'sobre',
] as const
export type SettingsSectionId = (typeof SETTINGS_SECTION_IDS)[number]

/** Where one of the app's own sections stands among the tabs: 10, 20, 30… */
export function settingsSectionOrder(id: SettingsSectionId): number {
  return (SETTINGS_SECTION_IDS.indexOf(id) + 1) * 10
}

/** Whether `id` is one of the app's own sections of Configurações. */
export function isAppSettingsSection(id: string): id is SettingsSectionId {
  return (SETTINGS_SECTION_IDS as readonly string[]).includes(id)
}

/** A section a module adds to Configurações: its tab, its title and its line, and its rows. */
export interface SettingsSectionSpec {
  /**
   * Its address ('#/configuracoes/<id>') and its tab's mark for the guides ('settings-tab-<id>');
   * none of the app's. Never changes once released: links and guides seen keep it.
   */
  id: string
  /** Its tab's name and its title. */
  label: string
  /** The line under its title. */
  lead: string
  /** Its tab among the app's, which are at 10, 20, 30… (after the app's on a tie). */
  order: number
  /** Its step in the guide of Configurações, on its tab, at its order among the app's tabs. */
  tour?: { title: string; text: string }
}

/** A row a module adds to a section of Configurações: a title and a line beside its control. */
export interface SettingsRowSpec {
  /** Unique within the module; '<module>:<id>' keys the row. */
  id: string
  /** One of the app's sections, or one a module of the set adds. */
  section: string
  /** Its place among the section's rows; the app's own rows are at 10, 20, 30… */
  order: number
  title: string
  text: string
  /**
   * 'browser': shown only where the vault lives in the browser, not in the app installed on the
   * computer (whose vault is a folder the person picks). Everywhere without it.
   */
  only?: 'browser'
  /** The control inside the row's panel. Loaded when the section shows, never with the definition. */
  load(): Promise<{ Row: ComponentType }>
}

/** A block a module adds to Início, which "Organizar Início" shows, hides and orders. */
export interface HomeBlockSpec {
  /**
   * What the vault keeps in home.blocks: '<module>' or '<module>-<name>', or an id of one of
   * Início's own blocks the app hands to this module (`ReservedNames.inheritedBlocks`: a block that
   * was the app's before the module took it over, kept as it was in the arrangements saved).
   * Never changes once released.
   */
  id: string
  /** Its name in "Organizar Início". */
  label: string
  /**
   * The line under its name in "Organizar Início": what it shows. Without it, where it comes from
   * ("Vem de <módulo>.").
   */
  description?: string
  /**
   * Whether it draws its own frame and its own heading (a line, a band): Início puts it in its row
   * as it is, without the panel with its name around it.
   */
  bare?: boolean
  /** Its place among Início's blocks by default; the app's own are at 20, 30, … */
  order: number
  /** Loaded when Início shows it, never with the definition. */
  load(): Promise<{ Block: ComponentType }>
}

/**
 * A step a module adds to Início's first steps: the short checklist shown under the greeting after
 * a vault is created on a device, until every step happened or the person dismisses it. A step is
 * left out while its module's area is hidden from the navigation, and the others do not wait for it.
 */
export interface FirstStepSpec {
  /**
   * '<module>' or '<module>-<name>', none of the app's ('note', 'review'): keys the step on the
   * screen. Kept nowhere, but the same rule as the module's other ids.
   */
  id: string
  /** What the step asks, on its button ("Crie um pacote de flashcards"). */
  label: string
  /** Its place among the steps; the app's own are at 10, 20, 30… (the app's first on a tie). */
  order: number
  /** One of the module's own commands: what the step's button runs. */
  command: string
  /**
   * Whether it has happened, read from the open vault's index: while the steps are shown, again
   * when the index changes and when the app writes to the event log. Light: it runs in the first
   * load, so it asks the index and imports nothing heavy. A read that fails counts as not yet.
   */
  done(index: VaultIndex): Promise<boolean>
}

/**
 * A part of Início's greeting: what waits for the person today in the module's area ("3 tarefas",
 * "12 revisões"), counted from the open vault's index. Início says, in one sentence and in the
 * parts' order, those whose count is above zero: the first with "para hoje" and its `detail`, the
 * others after it ("3 tarefas para hoje, 1 atrasada, e 12 revisões."). When none has a count, it
 * says the `quiet` line of the first part that has one, else that nothing is due today. A part is
 * left out while its module's area is hidden from the navigation, as a read that fails is.
 */
export interface GreetingPartSpec {
  /** '<module>' or '<module>-<name>': keys the part. Kept nowhere, but the module's ids' rule. */
  id: string
  /** Its place in the sentence, lowest first; no two parts share one. */
  order: number
  /**
   * What the part says now, read from the open vault's index for `today` ('AAAA-MM-DD', local):
   * when Início shows, and again when the index changes. Light: it runs in the first load, so it
   * asks the index and imports nothing heavy.
   */
  read(index: VaultIndex, today: string): Promise<GreetingPart>
}

/** What a part of Início's greeting says, as its module read it. */
export interface GreetingPart {
  /** What waits today; zero (or less) leaves the part out of the sentence. */
  count: number
  /** The count with its noun, bound so a narrow line never breaks between them ("3 tarefas"). */
  text: string
  /** What follows the part in the sentence (", 1 atrasada"); nothing when absent. */
  detail?: string
  /** What the greeting says when no part has a count ("Todas as tarefas… concluídas."). */
  quiet?: string
}
