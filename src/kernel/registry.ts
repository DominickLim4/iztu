import { useSyncExternalStore, type ComponentType } from 'react'
import {
  moduleSlug,
  SETTINGS_SECTION_IDS,
  type AnyModule,
  type CatalogKindSpec,
  type CommandSpec,
  type EntrySpec,
  type FileKindSpec,
  type FirstStepSpec,
  type GreetingPartSpec,
  type HomeBlockSpec,
  type ModuleMenu,
  type ModuleProvider,
  type ScreenProps,
  type SettingsRowSpec,
  type SettingsSectionSpec,
} from './module'
import type { AddressCapture } from './start'
import {
  SHELL_PLACES,
  shellSlot,
  typedNotesSlot,
  type ShellPiece,
  type ShellPlace,
  type Slot,
} from './slots'

// The module registry: the list of module definitions the app runs with, checked once, and the
// lookups the shell needs (a module by id, by URL segment; the declared commands in order). The
// shell installs its list at start; tests install a probe module and take it away again.

/** The rule the vault's navigation layout already imposes on an area id; URL segments follow it. */
const NAME = /^[a-z][a-z0-9-]{0,39}$/

/** What the shell keeps for itself: its own URL segments and its own areas. */
export interface ReservedNames {
  slugs: readonly string[]
  areas: readonly string[]
  /** The ids of Início's own blocks (what the vault keeps in home.blocks); none when absent. */
  blocks?: readonly string[]
  /**
   * Ids of blocks that were Início's own before a module took them over, each with the id of the
   * module it goes to: only that module declares it, as it was (arrangements saved before keep it),
   * without the '<module>-' of a new block. None when absent.
   */
  inheritedBlocks?: Readonly<Record<string, string>>
  /** The keys the app fills itself, by slot id; none when absent. */
  slotKeys?: Readonly<Record<string, readonly string[]>>
  /** The top folders of the vault the app's own areas keep; none when absent. */
  folders?: readonly string[]
  /** The kinds of the catalog the app shows itself (a note); none when absent. */
  catalogKinds?: readonly string[]
  /** The ids of Início's own first steps; none when absent. */
  firstSteps?: readonly string[]
  /** The extensions of the files the app opens itself ('.md'); none when absent. */
  extensions?: readonly string[]
  /** The kinds of focus subject the app gives itself ('note'); none when absent. */
  subjects?: readonly string[]
  /**
   * The app's own areas a module with no place in the navigation may belong to (its `parent`);
   * none when absent.
   */
  parentAreas?: readonly string[]
}

const NOTHING_RESERVED: ReservedNames = { slugs: [], areas: [] }

/** A declared command with the module that declared it. */
export interface ModuleCommand {
  module: AnyModule
  command: CommandSpec<unknown>
}

export interface ModuleRegistry {
  /** The definitions in the order they were given: the order of the navigation and the palette. */
  readonly modules: readonly AnyModule[]
  /** Every module's commands, module by module in list order, each in its declared order. */
  readonly commands: readonly ModuleCommand[]
  /** Every module's sections of Configurações, module by module in list order, as declared. */
  readonly settingsSections: readonly ModuleSettingsSection[]
  /** Every module's rows in Configurações, module by module in list order, as declared. */
  readonly settings: readonly ModuleSettingsRow[]
  /** Every module's blocks of Início, module by module in list order, as declared. */
  readonly home: readonly ModuleHomeBlock[]
  /** Every module's first steps, module by module in list order, as declared. */
  readonly firstSteps: readonly ModuleFirstStep[]
  /** Every module's parts of Início's greeting, in the order of the sentence (their `order`). */
  readonly greeting: readonly ModuleGreetingPart[]
  /** The modules' providers in list order: the first is mounted outermost. */
  readonly providers: readonly ModuleProviderEntry[]
  /** Every module's kinds of file, module by module in list order, as declared. */
  readonly files: readonly ModuleFileKind[]
  /** The kind of the file at `path`, by the extension of its name (in any case); none for a note. */
  fileKind(path: string): ModuleFileKind | undefined
  /** What the modules put in a slot, by key, each with its module, in list order. */
  slot<T>(slot: Slot<T>): ReadonlyMap<string, SlotEntry<T>>
  /** What the modules draw in a place of the shell, by order; the same list each time. */
  shell(place: ShellPlace): readonly ShellEntry[]
  byId(id: string): AnyModule | undefined
  /** The module whose URLs start with this segment; only modules with a route have one. */
  bySlug(slug: string): AnyModule | undefined
  /** The module that owns this top folder of the vault (compared in lower case). */
  byFolder(top: string): AnyModule | undefined
  /** The module that lists things of this kind in the catalog, with how it shows them. */
  catalogKind(kind: string): ModuleCatalogKind | undefined
  /** The way in outside the navigation's groups, with its module; null when no module has one. */
  readonly entry: ModuleEntry | null
  /** Every `ext` kind the modules write ('<module>.<name>'): the only ones the log writes. */
  readonly extKinds: ReadonlySet<string>
}

/** A kind of the catalog with the module that declared it. */
export interface ModuleCatalogKind {
  module: AnyModule
  spec: CatalogKindSpec
}

/** A module's way in outside the navigation's groups, with the module that declared it. */
export interface ModuleEntry {
  module: AnyModule
  entry: EntrySpec
}

/** A module's provider with the module that declared it. */
export interface ModuleProviderEntry {
  module: AnyModule
  provider: ModuleProvider
}

/** A declared row of Configurações with the module that declared it. */
export interface ModuleSettingsRow {
  module: AnyModule
  row: SettingsRowSpec
}

/** A declared section of Configurações with the module that declared it. */
export interface ModuleSettingsSection {
  module: AnyModule
  section: SettingsSectionSpec
}

/** A piece a module draws in the shell, with the module and its key. */
export interface ShellEntry {
  module: AnyModule
  key: string
  piece: ShellPiece
}

function refuse(definition: AnyModule, rule: string): never {
  throw new Error(`module "${definition.id}": ${rule}`)
}

function checkSettingsRow(
  definition: AnyModule,
  row: SettingsRowSpec,
  taken: ReadonlySet<string>,
  sections: ReadonlySet<string>,
): void {
  const name = `the settings row "${row.id}"`
  if (!NAME.test(row.id)) refuse(definition, `${name} must match ${NAME.source}`)
  if (taken.has(row.id)) refuse(definition, `${name} is declared twice`)
  // Read as plain strings: the declaration comes from a module, the check holds it to the list.
  if (
    !(SETTINGS_SECTION_IDS as readonly string[]).includes(row.section) &&
    !sections.has(row.section)
  ) {
    refuse(definition, `${name} is in "${row.section}", which is not a section of the settings`)
  }
  if (typeof row.order !== 'number' || !Number.isFinite(row.order)) {
    refuse(definition, `${name} needs a finite order`)
  }
  if (row.title.trim() === '' || row.text.trim() === '') {
    refuse(definition, `${name} needs a title and a text`)
  }
  if (row.only !== undefined && (row.only as string) !== 'browser') {
    refuse(definition, `${name} may only be "browser"-only`)
  }
}

/** A section of Configurações a module adds: a name of the rule, none of the app's nor taken. */
function checkSettingsSection(
  definition: AnyModule,
  section: SettingsSectionSpec,
  taken: ReadonlyMap<string, AnyModule>,
): void {
  const name = `the section "${section.id}" of the settings`
  if (!NAME.test(section.id)) refuse(definition, `${name} must match ${NAME.source}`)
  if ((SETTINGS_SECTION_IDS as readonly string[]).includes(section.id)) {
    refuse(definition, `${name} is one of the app’s`)
  }
  const holder = taken.get(section.id)
  if (holder === definition) refuse(definition, `${name} is declared twice`)
  if (holder !== undefined) refuse(definition, `${name} is taken by "${holder.id}"`)
  if (section.label.trim() === '' || section.lead.trim() === '') {
    refuse(definition, `${name} needs a label and a lead`)
  }
  if (typeof section.order !== 'number' || !Number.isFinite(section.order)) {
    refuse(definition, `${name} needs a finite order`)
  }
  const tour = section.tour
  if (tour !== undefined && (tour.title.trim() === '' || tour.text.trim() === '')) {
    refuse(definition, `${name} needs a title and a text in its guide step`)
  }
}

/** A piece of the shell: under a key of the module, in a place the shell has, at a free order. */
function checkShellPiece(
  definition: AnyModule,
  key: string,
  piece: ShellPiece,
  orders: ReadonlyMap<string, AnyModule>,
): void {
  const { id } = definition
  const name = `the piece "${key}" of the shell`
  const owned = key === id || (key.startsWith(`${id}-`) && key.length > id.length + 1)
  if (!owned) refuse(definition, `${name} must be "${id}" or "${id}-<name>"`)
  if (!(SHELL_PLACES as readonly string[]).includes(piece.place)) {
    refuse(definition, `${name} is in "${piece.place}", which is not a place of the shell`)
  }
  if (typeof piece.order !== 'number' || !Number.isFinite(piece.order)) {
    refuse(definition, `${name} needs a finite order`)
  }
  const holder = orders.get(`${piece.place} ${String(piece.order)}`)
  if (holder !== undefined) {
    refuse(
      definition,
      `the order ${String(piece.order)} of the shell’s "${piece.place}" is taken by "${holder.id}"`,
    )
  }
}

/** A declared kind of file with the module that declared it. */
export interface ModuleFileKind {
  module: AnyModule
  kind: FileKindSpec<unknown>
}

/** An extension: a dot and a name of lower-case letters, digits and dashes. */
const EXTENSION = /^\.[a-z0-9][a-z0-9-]{0,19}$/

/**
 * A kind of file: an extension of the rule, none of the app's nor taken, with a label, opened at a
 * place of the module's route whose location says its file.
 */
function checkFileKind(
  definition: AnyModule,
  kind: FileKindSpec<unknown>,
  taken: ReadonlyMap<string, AnyModule>,
  reserved: readonly string[],
): void {
  const name = `the file kind "${kind.extension}"`
  if (!EXTENSION.test(kind.extension)) refuse(definition, `${name} must be a dot and a name`)
  if (reserved.includes(kind.extension)) refuse(definition, `${name} is the app’s`)
  const holder = taken.get(kind.extension)
  if (holder === definition) refuse(definition, `${name} is declared twice`)
  if (holder !== undefined) refuse(definition, `${name} belongs to "${holder.id}"`)
  if (definition.route?.location.fileOf === undefined) {
    refuse(definition, `${name} needs a route whose location says its file (fileOf)`)
  }
  if (kind.label.trim() === '') refuse(definition, `${name} needs a label`)
  const create = kind.create
  if (create !== undefined && (create.here.trim() === '' || create.failed.trim() === '')) {
    refuse(definition, `${name} needs the texts of its item to create one`)
  }
}

/**
 * The kinds of focus subject a module gives (its `subjects` and the `subject` of its kinds of
 * file): each of the rule, none the app gives itself nor another module gives; and its subjects
 * asked somewhere it has (`at` with a route, `note` with folders).
 */
function checkSubjects(
  definition: AnyModule,
  taken: ReadonlyMap<string, AnyModule>,
  reserved: readonly string[],
): readonly string[] {
  const spec = definition.subjects
  const kinds: string[] = []
  if (spec !== undefined) {
    if (spec.kinds.length === 0) refuse(definition, 'its subjects need a kind')
    if (spec.at === undefined && spec.note === undefined) {
      refuse(definition, 'its subjects need `at` or `note`')
    }
    if (spec.at !== undefined && definition.route === undefined) {
      refuse(definition, 'its subjects `at` need a route')
    }
    if (spec.note !== undefined && (definition.folders ?? []).length === 0) {
      refuse(definition, 'its subjects `note` need folders')
    }
    for (const kind of spec.kinds) {
      if (kinds.includes(kind)) refuse(definition, `the subject kind "${kind}" is declared twice`)
      kinds.push(kind)
    }
  }
  for (const file of definition.files ?? []) {
    if (file.subject !== undefined && !kinds.includes(file.subject)) kinds.push(file.subject)
  }
  for (const kind of kinds) {
    const name = `the subject kind "${kind}"`
    if (!NAME.test(kind)) refuse(definition, `${name} must match ${NAME.source}`)
    if (reserved.includes(kind)) refuse(definition, `${name} is the app’s`)
    const holder = taken.get(kind)
    if (holder !== undefined) refuse(definition, `${name} belongs to "${holder.id}"`)
  }
  return kinds
}

/** The extension of the last name of `path`, in lower case ('.excalidraw'); '' without a dot. */
function extensionOf(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1)
  const dot = name.lastIndexOf('.')
  return dot === -1 ? '' : name.slice(dot).toLowerCase()
}

/** A declared first step with the module that declared it. */
export interface ModuleFirstStep {
  module: AnyModule
  step: FirstStepSpec
}

/**
 * A first step: the module's own id, none of the app's nor taken, at an order no other module's
 * step has (the app's own come first on a tie), with a label, running one of the module's commands.
 */
function checkFirstStep(
  definition: AnyModule,
  step: FirstStepSpec,
  taken: ReadonlyMap<string, AnyModule>,
  orders: ReadonlyMap<number, AnyModule>,
  reserved: readonly string[],
): void {
  const { id } = definition
  const name = `the first step "${step.id}"`
  const owned =
    step.id === id ||
    (step.id.startsWith(`${id}-`) && step.id.length > id.length + 1 && NAME.test(step.id))
  if (!owned) refuse(definition, `${name} must be "${id}" or "${id}-<name>"`)
  if (reserved.includes(step.id)) refuse(definition, `${name} is one of the app’s`)
  const holder = taken.get(step.id)
  if (holder === definition) refuse(definition, `${name} is declared twice`)
  if (holder !== undefined) refuse(definition, `${name} is taken by "${holder.id}"`)
  if (typeof step.order !== 'number' || !Number.isFinite(step.order)) {
    refuse(definition, `${name} needs a finite order`)
  }
  const before = orders.get(step.order)
  if (before !== undefined && before !== definition) {
    refuse(
      definition,
      `the order ${String(step.order)} of the first steps is taken by "${before.id}"`,
    )
  }
  if (step.label.trim() === '') refuse(definition, `${name} needs a label`)
  if (!(definition.commands ?? []).some((command) => command.id === step.command)) {
    refuse(definition, `${name} runs "${step.command}", which is not a command of this module`)
  }
}

/** A declared part of Início's greeting with the module that declared it. */
export interface ModuleGreetingPart {
  module: AnyModule
  part: GreetingPartSpec
}

/**
 * A part of the greeting: the module's own id, not taken, at an order no other part has (they are
 * said in that order, so two at one order would say themselves in no stable order).
 */
function checkGreetingPart(
  definition: AnyModule,
  part: GreetingPartSpec,
  taken: ReadonlyMap<string, AnyModule>,
  orders: ReadonlyMap<number, AnyModule>,
): void {
  const { id } = definition
  const name = `the greeting part "${part.id}"`
  const owned =
    part.id === id ||
    (part.id.startsWith(`${id}-`) && part.id.length > id.length + 1 && NAME.test(part.id))
  if (!owned) refuse(definition, `${name} must be "${id}" or "${id}-<name>"`)
  const holder = taken.get(part.id)
  if (holder === definition) refuse(definition, `${name} is declared twice`)
  if (holder !== undefined) refuse(definition, `${name} is taken by "${holder.id}"`)
  if (typeof part.order !== 'number' || !Number.isFinite(part.order)) {
    refuse(definition, `${name} needs a finite order`)
  }
  const before = orders.get(part.order)
  if (before !== undefined) {
    refuse(definition, `the order ${String(part.order)} of the greeting is taken by "${before.id}"`)
  }
}

/** A declared block of Início with the module that declared it. */
export interface ModuleHomeBlock {
  module: AnyModule
  block: HomeBlockSpec
}

/** The rule the vault keeps for an id in home.blocks (see '@/vault/home-layout'). */
const BLOCK_ID = /^[a-z0-9][a-z0-9-]{0,39}$/

/**
 * The blocks the app hands over, each to one module: in the rule the vault keeps, and none of them
 * still one of Início's own. Throws (naming no module: the app's lists disagree) otherwise.
 */
function checkInheritedBlocks(reserved: ReservedNames): ReadonlyMap<string, string> {
  const inherited = new Map(Object.entries(reserved.inheritedBlocks ?? {}))
  for (const block of inherited.keys()) {
    if (!BLOCK_ID.test(block)) {
      throw new Error(`the inherited block "${block}" must match ${BLOCK_ID.source}`)
    }
    if ((reserved.blocks ?? []).includes(block)) {
      throw new Error(`the block "${block}" cannot be both one of Início’s own and inherited`)
    }
  }
  return inherited
}

function checkHomeBlock(
  definition: AnyModule,
  block: HomeBlockSpec,
  taken: ReadonlySet<string>,
  reserved: readonly string[],
  inherited: ReadonlyMap<string, string>,
): void {
  const { id } = definition
  const name = `the block "${block.id}"`
  if (!BLOCK_ID.test(block.id)) refuse(definition, `${name} must match ${BLOCK_ID.source}`)
  const heir = inherited.get(block.id)
  if (heir !== undefined && heir !== id) {
    refuse(definition, `${name} was Início’s own and goes to "${heir}"`)
  }
  const owned =
    heir === id ||
    block.id === id ||
    (block.id.startsWith(`${id}-`) && block.id.length > id.length + 1)
  if (!owned) refuse(definition, `${name} must be "${id}" or "${id}-<name>"`)
  if (reserved.includes(block.id)) refuse(definition, `${name} is one of Início’s own`)
  if (taken.has(block.id)) refuse(definition, `${name} is declared twice`)
  if (typeof block.order !== 'number' || !Number.isFinite(block.order)) {
    refuse(definition, `${name} needs a finite order`)
  }
  if (block.label.trim() === '') refuse(definition, `${name} needs a label`)
  if (block.description?.trim() === '') refuse(definition, `${name} has an empty description`)
}

/** Each module a provider reads is mounted outside it: one with a provider, earlier in the list. */
function checkNeeds(
  definition: AnyModule,
  provider: ModuleProvider,
  definitions: readonly AnyModule[],
  earlier: readonly ModuleProviderEntry[],
): void {
  for (const needed of provider.needs ?? []) {
    const name = `its provider needs "${needed}"`
    if (needed === definition.id) refuse(definition, `${name}, which is this module`)
    const other = definitions.find((candidate) => candidate.id === needed)
    if (other === undefined) refuse(definition, `${name}, which is not a module of the set`)
    if (other.provider === undefined) refuse(definition, `${name}, which has no provider`)
    if (!earlier.some((entry) => entry.module === other)) {
      refuse(definition, `${name}, which must come before it in the list`)
    }
  }
}

/**
 * The parameters of the page's address a module's start takes (`provider.start.capture`): some,
 * each named once, none another module's, so no module is shown another's (a login's code).
 */
function checkCapture(
  definition: AnyModule,
  capture: AddressCapture<unknown>,
  owners: Map<string, AnyModule>,
): void {
  const parts = [
    ['query', capture.query],
    ['fragment', capture.fragment],
  ] as const
  if (parts.every(([, names]) => names.length === 0)) {
    refuse(definition, 'its capture needs the name of a parameter of the address')
  }
  for (const [part, names] of parts) {
    for (const parameter of names) {
      const name = `the parameter "${parameter}" of the address's ${part}`
      if (parameter.trim() === '') refuse(definition, `${name} needs a name`)
      const holder = owners.get(`${part} ${parameter}`)
      if (holder === definition) refuse(definition, `${name} is declared twice`)
      if (holder !== undefined) refuse(definition, `${name} is taken by "${holder.id}"`)
      owners.set(`${part} ${parameter}`, definition)
    }
  }
}

/**
 * The area a module with no place in the navigation belongs to: one the app lends, or the area of
 * a module of the set (`set`, by id) that has a place of its own.
 */
function checkParent(
  definition: AnyModule,
  set: ReadonlyMap<string, AnyModule>,
  lent: readonly string[],
): void {
  const { parent } = definition
  if (parent === undefined) return
  if (definition.nav !== undefined) {
    refuse(definition, 'a module with a place in the navigation has no parent area')
  }
  if (parent === definition.id) refuse(definition, 'its parent area is itself')
  if (lent.includes(parent)) return
  const other = set.get(parent)
  if (other === undefined) {
    refuse(definition, `its parent area "${parent}" is not an area of the app nor of a module`)
  }
  if (other.nav === undefined) {
    refuse(definition, `its parent area "${parent}" is a module with no place in the navigation`)
  }
}

/**
 * A way in outside the navigation's groups: the only one of the set (`before`, the module that had
 * one already), of a module with no place in the navigation nor an area it belongs to (the link
 * would never be the page shown), leading to its screen.
 */
function checkEntry(definition: AnyModule, before: ModuleEntry | null): void {
  const name = 'its entry outside the groups'
  if (before !== null) refuse(definition, `${name} is a second one, after "${before.module.id}"’s`)
  if (definition.nav !== undefined) {
    refuse(definition, 'a module with a place in the navigation has no entry outside the groups')
  }
  if (definition.parent !== undefined) {
    refuse(definition, 'a module with an entry outside the groups has no parent area')
  }
  if (definition.route === undefined) refuse(definition, `${name} needs a route`)
}

/** A value a module put in a slot, with the module. */
export interface SlotEntry<T> {
  module: AnyModule
  value: T
}

const NO_SLOT_ENTRIES: ReadonlyMap<string, SlotEntry<unknown>> = new Map()
const NO_SHELL_ENTRIES: readonly ShellEntry[] = Object.freeze([])

/** A top folder of the vault a module declares: one name of the rule, no one else's. */
function checkFolder(
  definition: AnyModule,
  folder: string,
  taken: ReadonlyMap<string, AnyModule>,
  reserved: readonly string[],
): void {
  const name = `the folder "${folder}"`
  if (!NAME.test(folder)) refuse(definition, `${name} must match ${NAME.source}`)
  if (reserved.includes(folder)) refuse(definition, `${name} is the app’s`)
  const holder = taken.get(folder)
  if (holder === definition) refuse(definition, `${name} is declared twice`)
  if (holder !== undefined) refuse(definition, `${name} belongs to "${holder.id}"`)
}

function checkCatalogKind(
  definition: AnyModule,
  kind: string,
  taken: ReadonlyMap<string, ModuleCatalogKind>,
  reserved: readonly string[],
): void {
  const name = `the catalog kind "${kind}"`
  if (!NAME.test(kind)) refuse(definition, `${name} must match ${NAME.source}`)
  if (reserved.includes(kind)) refuse(definition, `${name} is the app’s`)
  const holder = taken.get(kind)?.module
  if (holder !== undefined) refuse(definition, `${name} belongs to "${holder.id}"`)
}

/**
 * A note type the catalog gives (a kind's `note`) is the app's catalog's to answer for, before any
 * module's typed notes: no module speaks for it through the slot of typed notes.
 */
function checkTypedNotes(
  typed: ReadonlyMap<string, SlotEntry<unknown>> | undefined,
  catalogKinds: ReadonlyMap<string, ModuleCatalogKind>,
): void {
  for (const { module, spec } of catalogKinds.values()) {
    const note = spec.note ?? ''
    const holder = typed?.get(note)?.module
    if (holder !== undefined) refuse(holder, `typed notes "${note}" are of "${module.id}"`)
  }
}

/** Checks the set and builds its lookups; throws, naming the module and the rule, when invalid. */
export function createModuleRegistry(
  definitions: readonly AnyModule[],
  reserved: ReservedNames,
): ModuleRegistry {
  const byId = new Map<string, AnyModule>()
  const bySlug = new Map<string, AnyModule>()
  const commandIds = new Set<string>()
  const navOrders = new Map<string, AnyModule>()
  const commands: ModuleCommand[] = []
  const settings: ModuleSettingsRow[] = []
  const settingsSections: ModuleSettingsSection[] = []
  const sectionOwners = new Map<string, AnyModule>()
  /** Every section the set declares, so a row may go in one a later module adds. */
  const declaredSections = new Set(
    definitions.flatMap((definition) => (definition.settingsSections ?? []).map(({ id }) => id)),
  )
  const shellOrders = new Map<string, AnyModule>()
  const shellEntries: ShellEntry[] = []
  const blockIds = new Set<string>()
  const inheritedBlocks = checkInheritedBlocks(reserved)
  const slots = new Map<string, Map<string, SlotEntry<unknown>>>()
  const home: ModuleHomeBlock[] = []
  const firstSteps: ModuleFirstStep[] = []
  const stepOwners = new Map<string, AnyModule>()
  const stepOrders = new Map<number, AnyModule>()
  const greeting: ModuleGreetingPart[] = []
  const partOwners = new Map<string, AnyModule>()
  const partOrders = new Map<number, AnyModule>()
  const providers: ModuleProviderEntry[] = []
  const addressOwners = new Map<string, AnyModule>()
  const byFolder = new Map<string, AnyModule>()
  const catalogKinds = new Map<string, ModuleCatalogKind>()
  const files: ModuleFileKind[] = []
  const byExtension = new Map<string, AnyModule>()
  const kindByExtension = new Map<string, ModuleFileKind>()
  /** The guides of screens, by id: their ids share the namespace of the areas. */
  const tourIds = new Map<string, AnyModule>()
  /** The kinds of focus subject, by the module that gives them. */
  const subjectOwners = new Map<string, AnyModule>()
  let entry: ModuleEntry | null = null
  const extKinds = new Set<string>()

  for (const definition of definitions) {
    const { id } = definition
    if (!NAME.test(id)) refuse(definition, `the id must match ${NAME.source}`)
    if (byId.has(id)) refuse(definition, 'the id is used by another module')
    if (reserved.areas.includes(id)) refuse(definition, 'the id is already an area of the app')
    const guide = tourIds.get(id)
    if (guide !== undefined) refuse(definition, `the id is a guide of "${guide.id}"`)
    byId.set(id, definition)

    for (const name of definition.ext ?? []) {
      if (!NAME.test(name)) refuse(definition, `the ext kind "${name}" must match ${NAME.source}`)
      const kind = `${id}.${name}`
      if (extKinds.has(kind)) refuse(definition, `the ext kind "${name}" is declared twice`)
      extKinds.add(kind)
    }

    for (const tour of definition.tours ?? []) {
      const name = `the guide "${tour.id}"`
      if (!NAME.test(tour.id)) refuse(definition, `${name} must match ${NAME.source}`)
      if (reserved.areas.includes(tour.id)) refuse(definition, `${name} is an area of the app`)
      const holder = byId.get(tour.id) ?? tourIds.get(tour.id)
      if (holder === definition) refuse(definition, `${name} is declared twice or is its own id`)
      if (holder !== undefined) refuse(definition, `${name} is taken by "${holder.id}"`)
      if (tour.area.trim() === '') refuse(definition, `${name} needs an area's name`)
      tourIds.set(tour.id, definition)
    }

    const slug = moduleSlug(definition)
    if (slug !== null) {
      if (!NAME.test(slug)) {
        refuse(definition, `the URL segment "${slug}" must match ${NAME.source}`)
      }
      if (bySlug.has(slug)) {
        refuse(definition, `the URL segment "${slug}" is used by another module`)
      }
      if (reserved.slugs.includes(slug)) {
        refuse(definition, `the URL segment "${slug}" is reserved by the app`)
      }
      bySlug.set(slug, definition)
    }

    const own = definition.commands ?? []
    for (const command of own) {
      const namespaced =
        (command.id.startsWith(`${id}.`) && command.id.length > id.length + 1) ||
        command.id === `nav.${id}`
      if (!namespaced) {
        refuse(definition, `the command "${command.id}" must be "${id}.<name>" or "nav.${id}"`)
      }
      if (commandIds.has(command.id)) {
        refuse(definition, `the command "${command.id}" is declared twice`)
      }
      commandIds.add(command.id)
      commands.push({ module: definition, command })
    }

    for (const entry of definition.create ?? []) {
      if (!own.some((command) => command.id === entry.command)) {
        refuse(
          definition,
          `the create entry "${entry.label}" runs "${entry.command}", which is not a command of this module`,
        )
      }
    }

    if (definition.nav !== undefined) {
      const { group, order } = definition.nav
      const key = `${group} ${String(order)}`
      const holder = navOrders.get(key)
      if (holder !== undefined) {
        refuse(
          definition,
          `the order ${String(order)} of the group "${group}" is taken by "${holder.id}"`,
        )
      }
      navOrders.set(key, definition)
      const opening = definition.nav.opening
      if (opening !== undefined) {
        const name = 'its balloon in the opening'
        if (typeof opening.order !== 'number' || !Number.isFinite(opening.order)) {
          refuse(definition, `${name} needs a finite order`)
        }
        if (opening.text.trim() === '') refuse(definition, `${name} needs a text`)
      }
      const setup = definition.nav.setup
      if (setup?.text?.trim() === '') {
        refuse(definition, 'its line in the opening’s list of areas needs a text')
      }
    }

    for (const section of definition.settingsSections ?? []) {
      checkSettingsSection(definition, section, sectionOwners)
      sectionOwners.set(section.id, definition)
      settingsSections.push({ module: definition, section })
    }

    const rowIds = new Set<string>()
    for (const row of definition.settings ?? []) {
      checkSettingsRow(definition, row, rowIds, declaredSections)
      rowIds.add(row.id)
      settings.push({ module: definition, row })
    }

    for (const block of definition.home ?? []) {
      checkHomeBlock(definition, block, blockIds, reserved.blocks ?? [], inheritedBlocks)
      blockIds.add(block.id)
      home.push({ module: definition, block })
    }

    for (const step of definition.firstSteps ?? []) {
      checkFirstStep(definition, step, stepOwners, stepOrders, reserved.firstSteps ?? [])
      stepOwners.set(step.id, definition)
      stepOrders.set(step.order, definition)
      firstSteps.push({ module: definition, step })
    }

    for (const part of definition.greeting ?? []) {
      checkGreetingPart(definition, part, partOwners, partOrders)
      partOwners.set(part.id, definition)
      partOrders.set(part.order, definition)
      greeting.push({ module: definition, part })
    }

    for (const { slot, key, value } of definition.slots ?? []) {
      const name = `the key "${key}" of the slot "${slot.id}"`
      if (!NAME.test(key)) refuse(definition, `${name} must match ${NAME.source}`)
      if (reserved.slotKeys?.[slot.id]?.includes(key) === true) {
        refuse(definition, `${name} is the app’s own`)
      }
      const filled = slots.get(slot.id) ?? new Map<string, SlotEntry<unknown>>()
      const holder = filled.get(key)?.module
      if (holder === definition) refuse(definition, `${name} is declared twice`)
      if (holder !== undefined) refuse(definition, `${name} is taken by "${holder.id}"`)
      if (slot.id === shellSlot.id) {
        const piece = value as ShellPiece
        checkShellPiece(definition, key, piece, shellOrders)
        shellOrders.set(`${piece.place} ${String(piece.order)}`, definition)
        shellEntries.push({ module: definition, key, piece })
      }
      filled.set(key, { module: definition, value })
      slots.set(slot.id, filled)
    }

    if (definition.provider !== undefined) {
      checkNeeds(definition, definition.provider, definitions, providers)
      providers.push({ module: definition, provider: definition.provider })
      const capture = definition.provider.start?.capture
      if (capture !== undefined) checkCapture(definition, capture, addressOwners)
    }

    for (const folder of definition.folders ?? []) {
      checkFolder(definition, folder, byFolder, reserved.folders ?? [])
      byFolder.set(folder, definition)
    }

    for (const [kind, spec] of Object.entries(definition.catalog ?? {})) {
      checkCatalogKind(definition, kind, catalogKinds, reserved.catalogKinds ?? [])
      catalogKinds.set(kind, { module: definition, spec })
    }

    for (const kind of definition.files ?? []) {
      checkFileKind(definition, kind, byExtension, reserved.extensions ?? [])
      byExtension.set(kind.extension, definition)
      const entry = { module: definition, kind }
      kindByExtension.set(kind.extension, entry)
      files.push(entry)
    }

    for (const kind of checkSubjects(definition, subjectOwners, reserved.subjects ?? [])) {
      subjectOwners.set(kind, definition)
    }

    if (definition.entry !== undefined) {
      checkEntry(definition, entry)
      entry = { module: definition, entry: definition.entry }
    }
  }

  for (const definition of definitions) checkParent(definition, byId, reserved.parentAreas ?? [])
  checkTypedNotes(slots.get(typedNotesSlot.id), catalogKinds)

  const shell = new Map<ShellPlace, readonly ShellEntry[]>(
    SHELL_PLACES.map((place) => [
      place,
      Object.freeze(
        shellEntries
          .filter((entry) => entry.piece.place === place)
          .sort((a, b) => a.piece.order - b.piece.order),
      ),
    ]),
  )

  return {
    modules: Object.freeze([...definitions]),
    commands: Object.freeze(commands),
    settingsSections: Object.freeze(settingsSections),
    settings: Object.freeze(settings),
    home: Object.freeze(home),
    firstSteps: Object.freeze(firstSteps),
    greeting: Object.freeze(greeting.sort((a, b) => a.part.order - b.part.order)),
    providers: Object.freeze(providers),
    files: Object.freeze(files),
    fileKind: (path) => kindByExtension.get(extensionOf(path)),
    slot: <T>(slot: Slot<T>) =>
      (slots.get(slot.id) ?? NO_SLOT_ENTRIES) as ReadonlyMap<string, SlotEntry<T>>,
    shell: (place) => shell.get(place) ?? NO_SHELL_ENTRIES,
    byId: (id) => byId.get(id),
    bySlug: (slug) => bySlug.get(slug),
    byFolder: (top) => byFolder.get(top.toLowerCase()),
    catalogKind: (kind) => catalogKinds.get(kind),
    entry,
    extKinds,
  }
}

const EMPTY = createModuleRegistry([], NOTHING_RESERVED)

/** Installed registries, latest last; the latest is the one in use. */
let installed: readonly ModuleRegistry[] = []
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of [...listeners]) listener()
}

/**
 * Puts the set in use (after checking it against what the app reserves) until the returned function
 * is called. Undoing an install that is no longer the latest leaves the latest in use.
 */
export function installModules(
  definitions: readonly AnyModule[],
  reserved: ReservedNames = NOTHING_RESERVED,
): () => void {
  const registry = createModuleRegistry(definitions, reserved)
  installed = [...installed, registry]
  emit()
  let active = true
  return () => {
    if (!active) return
    active = false
    installed = installed.filter((entry) => entry !== registry)
    emit()
  }
}

/** The registry in use; the same object until an install or an undo changes it. */
export function getModules(): ModuleRegistry {
  return installed.at(-1) ?? EMPTY
}

export function subscribeModules(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The kind a module declares for the file at `path`, in the registry in use; none for a note. */
export function fileKindOf(path: string): ModuleFileKind | undefined {
  return getModules().fileKind(path)
}

/** The registry in use; re-renders when it changes. */
export function useModules(): ModuleRegistry {
  return useSyncExternalStore(subscribeModules, getModules, getModules)
}

interface LoadedRoute {
  Screen: ComponentType<ScreenProps<unknown>>
}

const loads = new WeakMap<AnyModule, Promise<LoadedRoute>>()

/** Keeps the promise; forgets it when the load fails, so the next try loads again. */
export function loadModuleRoute(definition: AnyModule): Promise<LoadedRoute> {
  const kept = loads.get(definition)
  if (kept !== undefined) return kept
  const route = definition.route
  if (route === undefined) {
    return Promise.reject(new Error(`module "${definition.id}": it has no route to load`))
  }
  // A load that throws instead of rejecting is a failure like any other.
  const loading = new Promise<LoadedRoute>((resolve) => {
    resolve(route.load())
  }).catch((error: unknown) => {
    if (loads.get(definition) === loading) loads.delete(definition)
    throw error
  })
  loads.set(definition, loading)
  return loading
}

/**
 * The promise kept for `key`, or a new one from `load`; a failed load is forgotten, so the next try
 * loads again. A load that throws instead of rejecting is a failure like any other.
 */
function keptLoad<K extends object, T>(
  loads: WeakMap<K, Promise<T>>,
  key: K,
  load: () => Promise<T>,
): Promise<T> {
  const kept = loads.get(key)
  if (kept !== undefined) return kept
  const loading = new Promise<T>((resolve) => {
    resolve(load())
  }).catch((error: unknown) => {
    if (loads.get(key) === loading) loads.delete(key)
    throw error
  })
  loads.set(key, loading)
  return loading
}

interface LoadedSettingsRow {
  Row: ComponentType
}

const rowLoads = new WeakMap<SettingsRowSpec, Promise<LoadedSettingsRow>>()

/** Keeps the promise per row; forgets it when the load fails, so the next try loads again. */
export function loadSettingsRow(entry: ModuleSettingsRow): Promise<LoadedSettingsRow> {
  const { row } = entry
  return keptLoad(rowLoads, row, () => row.load())
}

interface LoadedHomeBlock {
  Block: ComponentType
}

const blockLoads = new WeakMap<HomeBlockSpec, Promise<LoadedHomeBlock>>()

/** Keeps the promise per block; forgets it when the load fails, so the next try loads again. */
export function loadHomeBlock(entry: ModuleHomeBlock): Promise<LoadedHomeBlock> {
  const { block } = entry
  return keptLoad(blockLoads, block, () => block.load())
}

const menus = new WeakMap<AnyModule, Promise<ModuleMenu<unknown, unknown>>>()

/** Keeps the promise; forgets it when the load fails, so the next try loads again. */
export function loadModuleMenu(definition: AnyModule): Promise<ModuleMenu<unknown, unknown>> {
  const kept = menus.get(definition)
  if (kept !== undefined) return kept
  const load = definition.menu
  if (load === undefined) {
    return Promise.reject(new Error(`module "${definition.id}": it has no menu to load`))
  }
  // A load that throws instead of rejecting is a failure like any other.
  const loading = new Promise<{ menu: ModuleMenu<unknown, unknown> }>((resolve) => {
    resolve(load())
  }).then(
    (loaded) => loaded.menu,
    (error: unknown) => {
      if (menus.get(definition) === loading) menus.delete(definition)
      throw error
    },
  )
  menus.set(definition, loading)
  return loading
}
