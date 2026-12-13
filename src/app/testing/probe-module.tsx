import { FlaskConical, TestTube } from 'lucide-react'
import {
  contribute,
  dayTasksSlot,
  defineModule,
  fencedBlockSlot,
  go,
  leanFoldSlot,
  noteAccessorySlot,
  SHELL_PLACES,
  shellSlot,
  typedNotesSlot,
  type AnyModule,
  type ModuleRoute,
} from '@/kernel'
import type { DayTasks, ModuleCount, ModuleDefinition, SubjectSpec } from '@/kernel'
import type { VaultIndex } from '@/vault'
import { createProbeNotes, type ProbeNotes } from './probe-notes'
import { probeFold } from './probe-fold'
import { createProbeCounter } from './probe-provider'
import { ProbeAccessory, ProbeFencedBlock, probePiece } from './probe-slots'

// The probe ("sonda"): a module for tests only, never in APP_MODULES. It declares every part of
// the module contract, so a test can install it and see the shell read each one. Its places: the
// list ('#/sonda') and an item ('#/sonda/item/<nome>'), each with a tab after '?' ('?aba=detalhe').
// An item is shown by one pane at a time, titles its pane, draws its pane's header and is about the
// note of its name in sonda/. Asked to (`coursePlaces`), it also shows the places of a course: the
// course in sonda/<nome> is the item <nome>, and that course's lesson 'detalhe' is the item's tab
// of that name. With `fold`, Tela enxuta folds its side list (see probe-fold); with `screenTour`,
// an item's screen has a guide of its own. Its provider is handed what its start made (a device key
// read before the first render, `?sonda=…` taken out of the address); with `shell`, it draws a piece
// in each place of the shell; with `section`, it adds a section to Configurações; with `firstStep`,
// a step to Início's first steps; with `files`, it owns the kind of file '.ensaio' (any folder),
// shown at '#/sonda/arquivo/<path>' by one pane at a time. Its kind of finding in Saúde dos dados
// is told in probe-health; an index made with probe-contribution reports it.

export const PROBE_ID = 'sonda'

export interface ProbeLocation {
  item: string | null
  tab: 'resumo' | 'detalhe'
  /** A file of the probe's kind ('.ensaio'), when the place shows one. */
  file?: string
}

const ITEM = 'item'
const FILE = 'arquivo'
/** The kind of file the probe owns with `files`. */
export const PROBE_EXTENSION = '.ensaio'

/** The file of the probe's kind an address names after 'arquivo'; null for none. */
function fileName(path: readonly string[]): string | null {
  if (path.length < 2 || path[0] !== FILE) return null
  const file = path.slice(1).join('/')
  return file.toLowerCase().endsWith(PROBE_EXTENSION) ? file : null
}

/** A file's name without its folder nor the probe's extension. */
function bareName(file: string): string {
  return file.slice(file.lastIndexOf('/') + 1).slice(0, -PROBE_EXTENSION.length)
}
const TAB_PARAM = 'aba'
const MAX_ITEM_LENGTH = 60

function itemName(path: readonly string[]): string | null {
  if (path.length !== 2 || path[0] !== ITEM) return null
  const name = path[1] ?? ''
  return name !== '' && name === name.trim() && name.length <= MAX_ITEM_LENGTH ? name : null
}

/** The folder of the course an item stands for, and the one lesson an item has. */
const COURSE_DIR = /^sonda\/([^/]+)$/iu
const LESSON = 'detalhe'

type ProbeLoad = ModuleRoute<ProbeLocation>['load']
type ProbeMenuLoad = NonNullable<ModuleDefinition<ProbeLocation>['menu']>

const loadScreen: ProbeLoad = () =>
  import('./probe-screen').then((module) => ({ Screen: module.ProbeScreen }))

/** The control of the probe's rows in Configurações, loaded as a module's row control is. */
const loadSettingRow = () =>
  import('./probe-settings').then((module) => ({ Row: module.ProbeSettingRow }))

/** The content of the probe's block on Início, loaded as a module's block is. */
const loadHomeBlock = () =>
  import('./probe-home').then((module) => ({ Block: module.ProbeHomeBlock }))
const loadOldBlock = () =>
  import('./probe-home').then((module) => ({ Block: module.ProbeOldBlock }))

/** The places of a course as the probe shows them: a course is an item, its lesson the item's tab. */
const coursePlaces: Pick<ModuleRoute<ProbeLocation>['location'], 'ofPlace' | 'placeOf'> = {
  ofPlace: (place) => {
    const item = COURSE_DIR.exec(place.course)?.[1]
    if (item === undefined) return null
    if (place.name === 'course') return { item, tab: 'resumo' }
    return place.lesson === LESSON ? { item, tab: 'detalhe' } : null
  },
  placeOf: (location) => {
    if (location.item === null) return null
    const course = `sonda/${location.item}`
    return location.tab === 'detalhe'
      ? { name: 'lesson', course, lesson: LESSON }
      : { name: 'course', course }
  },
}

/**
 * The probe; `load` replaces how its screen arrives (a test that makes the first try fail), and
 * `menu` how its menu in the menu bar arrives, `count` its number in the navigation and `dayTasks`
 * the day's tasks it gives the shell (neither without). Each probe has its own provider and count, and the
 * notes it types (`notes`, for a test to say which). With `coursePlaces`, its items show the places
 * of a course; `noteOfItem: false` leaves an item about no note (no `pathOf`).
 */
export function createProbeModule(
  options: {
    load?: ProbeLoad
    menu?: ProbeMenuLoad
    notes?: ProbeNotes
    count?: ModuleCount
    dayTasks?: DayTasks
    coursePlaces?: boolean
    noteOfItem?: boolean
    fold?: boolean
    screenTour?: boolean
    section?: boolean
    shell?: boolean
    firstStep?: boolean
    /**
     * Its part of Início's greeting, after the tasks' (10) and the reviews' (20): the notes of
     * sonda/, as "ensaios"; with 'fails', a part whose reading fails.
     */
    greeting?: boolean | 'fails'
    /** Owns the kind of file '.ensaio'. */
    files?: boolean
    /** What a focus session is about at its places and on its notes (peça 13), as given. */
    subjects?: SubjectSpec<ProbeLocation>
    /**
     * Also declares, as it was, this id of a block that was Início's own (the app must hand it to
     * the probe: `ReservedNames.inheritedBlocks`), drawing its own frame, at 65.
     */
    inheritedBlock?: string
  } = {},
): AnyModule {
  const notes = options.notes ?? createProbeNotes()
  const counter = createProbeCounter(() => probe, notes)
  const probe = defineModule<ProbeLocation>({
    id: PROBE_ID,
    label: 'Sonda',
    provider: counter.provider,
    route: {
      location: {
        parse: (path, query) => {
          const file = fileName(path)
          if (file !== null) return { item: null, tab: 'resumo', file }
          return {
            item: itemName(path),
            tab: new URLSearchParams(query).get(TAB_PARAM) === 'detalhe' ? 'detalhe' : 'resumo',
          }
        },
        format: (location) =>
          location.file === undefined
            ? {
                path: location.item === null ? [] : [ITEM, location.item],
                query: location.tab === 'detalhe' ? `${TAB_PARAM}=detalhe` : '',
              }
            : { path: [FILE, ...location.file.split('/')], query: '' },
        // A note right inside sonda/ is shown as the item of its name.
        ofPath: (path) => {
          const match = /^sonda\/([^/]+)\.md$/iu.exec(path)
          return match?.[1] === undefined ? null : { item: match[1], tab: 'resumo' }
        },
        recentKey: (location) => (location.item === null ? null : `sonda:${location.item}`),
        startsTour: (location) => location.item === null,
        // An item is about the note of its name, right inside sonda/ (the inverse of ofPath).
        ...(options.noteOfItem === false
          ? {}
          : {
              pathOf: (location: ProbeLocation) =>
                location.item === null ? null : `sonda/${location.item}.md`,
            }),
        ...(options.coursePlaces === true ? coursePlaces : {}),
        // A pane on an item is titled by it, on a file by its name; on the list, by the module's
        // label.
        title: (location) =>
          location.file !== undefined
            ? bareName(location.file)
            : location.item === null
              ? null
              : `Sonda ${location.item}`,
        // An item, or a file, is shown by one pane at a time.
        single: (location) => location.item !== null || location.file !== undefined,
        // The tabs of an item are one screen: it stays mounted from one to the other.
        screen: (location) =>
          location.file === undefined ? { item: location.item, tab: 'resumo' } : location,
        fileOf: (location) => location.file ?? null,
      },
      load: options.load ?? loadScreen,
      texts: { loading: 'Carregando a sonda…', loadFailed: 'A sonda não carregou.' },
      // An item's screen draws the pane's header itself.
      ownsHeader: (location) => location.item !== null,
    },
    nav: {
      group: 'practice',
      order: 90,
      icon: FlaskConical,
      opening: { order: 65, text: 'Teste cada parte do contrato.' },
      ...(options.count === undefined ? {} : { count: options.count }),
    },
    menu: options.menu ?? (() => import('./probe-menu')),
    // The words of its kind of finding in Saúde dos dados (its domain part: probe-contribution).
    health: () => import('./probe-health'),
    commands: [
      {
        id: 'nav.sonda',
        title: 'Ir para a sonda',
        group: 'navigation',
        area: true,
        keywords: ['sonda', 'teste'],
        run: () => {
          go({ name: 'module', module: PROBE_ID })
        },
      },
      {
        id: 'sonda.new',
        title: 'Nova sonda',
        area: true,
        keywords: ['sonda', 'nova'],
        run: (context) => {
          const here = context.here()
          go({ name: 'module', module: PROBE_ID, path: [ITEM, here?.item ?? 'nova'] })
        },
      },
      {
        id: 'sonda.contar',
        title: 'Contar na sonda',
        keywords: ['sonda', 'contar'],
        when: () => counter.mounted(),
        run: () => {
          counter.add()
        },
      },
    ],
    create: [{ command: 'sonda.new', label: 'Sonda', section: 2, order: 90, thing: 'uma sonda' }],
    // A step of its own among Início's first steps, between the pack's (20) and the review's (30),
    // done once a note of sonda/ exists (when a test asks: it changes the first steps).
    ...(options.firstStep === true
      ? {
          firstSteps: [
            {
              id: PROBE_ID,
              label: 'Experimente a sonda',
              order: 25,
              command: 'sonda.new',
              done: async (index: VaultIndex) =>
                (await index.noteList()).some((note) => note.path.startsWith('sonda/')),
            },
          ],
        }
      : {}),
    ...(options.greeting === undefined || options.greeting === false
      ? {}
      : {
          greeting: [
            {
              id: PROBE_ID,
              order: 30,
              read: async (index: VaultIndex) => {
                if (options.greeting === 'fails') throw new Error('unreadable')
                const count = (await index.noteList()).filter((note) =>
                  note.path.startsWith('sonda/'),
                ).length
                return {
                  count,
                  text: `${String(count)}\u00a0${count === 1 ? 'ensaio' : 'ensaios'}`,
                }
              },
            },
          ],
        }),
    tour: {
      steps: [
        { title: 'A sonda', text: 'Uma tela feita para os testes.', target: 'probe-heading' },
      ],
    },
    // An item's screen has a guide of its own (it never starts by itself: see startsTour).
    ...(options.screenTour === true
      ? {
          tours: [
            {
              id: 'sonda-item',
              area: 'Item da sonda',
              steps: [{ title: 'O item', text: 'Um item da sonda.', target: 'probe-heading' }],
              at: (location: ProbeLocation) => location.item !== null,
            },
          ],
        }
      : {}),
    // A section of its own between Dados and Sobre, with a step in the guide and a row only for the
    // browser (when a test asks: it changes the tabs and the guide of Configurações).
    ...(options.section === true
      ? {
          settingsSections: [
            {
              id: 'sonda',
              label: 'Sonda',
              lead: 'A seção da sonda.',
              order: 45,
              tour: { title: 'Sonda', text: 'Uma aba que a sonda acrescenta às configurações.' },
            },
          ],
        }
      : {}),
    settings: [
      ...(options.section === true
        ? [
            {
              id: 'propria',
              section: 'sonda',
              order: 10,
              title: 'Linha da sonda',
              text: 'Uma linha na seção da sonda.',
              only: 'browser' as const,
              load: loadSettingRow,
            },
          ]
        : []),
      {
        id: 'aviso',
        section: 'acessibilidade',
        order: 15,
        title: 'Aviso da sonda',
        text: 'Uma linha da sonda em Acessibilidade.',
        load: loadSettingRow,
      },
      {
        id: 'copia',
        section: 'dados',
        order: 10,
        title: 'Cópia da sonda',
        text: 'Uma linha da sonda em Dados.',
        load: loadSettingRow,
      },
    ],
    home: [
      { id: 'sonda-resumo', label: 'Resumo da sonda', order: 35, load: loadHomeBlock },
      ...(options.inheritedBlock === undefined
        ? []
        : [
            {
              id: options.inheritedBlock,
              label: 'Resumo antigo',
              description: 'Era do Início; agora vem da sonda.',
              order: 65,
              bare: true,
              load: loadOldBlock,
            },
          ]),
    ],
    slots: [
      contribute(noteAccessorySlot, PROBE_ID, ProbeAccessory),
      contribute(fencedBlockSlot, PROBE_ID, ProbeFencedBlock),
      contribute(typedNotesSlot, PROBE_ID, notes),
      ...(options.dayTasks === undefined
        ? []
        : [contribute(dayTasksSlot, 'today', options.dayTasks)]),
      ...(options.fold === true ? [contribute(leanFoldSlot, PROBE_ID, probeFold)] : []),
      // A piece in each place of the shell, after what the app's modules draw there (when a test
      // asks: they take room in the top bar and over the panes).
      ...(options.shell === true
        ? SHELL_PLACES.map((place) =>
            contribute(shellSlot, place === 'topbar' ? PROBE_ID : `${PROBE_ID}-${place}`, {
              place,
              order: 90,
              Piece: probePiece(place),
            }),
          )
        : []),
    ],
    folders: ['sonda'],
    ...(options.subjects === undefined ? {} : { subjects: options.subjects }),
    ...(options.files === true
      ? {
          files: [
            {
              extension: PROBE_EXTENSION,
              label: 'Ensaio',
              icon: TestTube,
              open: (path) => ({ item: null, tab: 'resumo', file: path }),
              // The probe makes no file: it gives the path a new one would have (and refuses in a
              // folder named 'falha').
              create: {
                here: 'Novo ensaio aqui',
                failed: 'O ensaio não foi criado.',
                make: (dir) =>
                  dir?.endsWith('/falha') === true
                    ? Promise.reject(new Error('refused'))
                    : Promise.resolve(`${dir ?? 'sonda'}/Novo${PROBE_EXTENSION}`),
              },
              preview: (path, label) => {
                const element = document.createElement('span')
                element.className = 'probe-preview'
                element.textContent = `Prévia do ensaio ${label} (${path})`
                return { element, destroy: () => undefined }
              },
            },
          ],
        }
      : {}),
  })
  return probe
}

export const probeModule = createProbeModule()
