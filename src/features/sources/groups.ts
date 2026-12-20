import type { Hue } from '@/vault'
import type { GuideFile } from '@/vault/sources'

// The theme groups Fontes' page is divided into, each with a hue of the theme (the hues folders
// and flashcards use; never red, which only ever means something failed): a category's `group`
// names one by its word or by its name. A category without a group that came from the ready-made
// collection gets the collection's group, found by its file's name, when it is read: nothing is
// written to the file for that (content changes only when the person edits it). Any other
// category, and one naming a group the app does not know, is in "Outras". Light: the page and the
// collection both read it; the collection itself (./acervo) is not imported here.

export interface SourceGroup {
  id: string
  label: string
  hue: Hue
}

/** In the order the page shows them. Neighbours never share a hue. */
export const SOURCE_GROUPS = [
  { id: 'fundamentos', label: 'Fundamentos', hue: 'teal' },
  { id: 'linguagens', label: 'Linguagens', hue: 'yellow' },
  { id: 'frontend', label: 'Frontend', hue: 'purple' },
  { id: 'backend', label: 'Backend', hue: 'green' },
  { id: 'fullstack', label: 'Fullstack e mobile', hue: 'orange' },
  { id: 'arquitetura', label: 'Arquitetura', hue: 'blue' },
  { id: 'infra', label: 'Infra e DevOps', hue: 'teal' },
  { id: 'carreira', label: 'Carreira', hue: 'purple' },
] as const satisfies readonly SourceGroup[]

export type SourceGroupId = (typeof SOURCE_GROUPS)[number]['id']

/**
 * The group of each category of the ready-made collection, by its file's name in fontes/: what
 * the collection writes as `group`, and what a category it wrote before groups existed is read as.
 */
export const ACERVO_GROUPS: Readonly<Record<string, SourceGroupId>> = {
  'Estudos gerais': 'fundamentos',
  'Treino de algoritmos': 'fundamentos',
  'Git e GitHub': 'fundamentos',
  'Testes e qualidade': 'fundamentos',
  JavaScript: 'linguagens',
  TypeScript: 'linguagens',
  Python: 'linguagens',
  'HTML e CSS': 'frontend',
  React: 'frontend',
  'Next.js': 'frontend',
  'UI e UX': 'frontend',
  Microfrontends: 'frontend',
  'Node.js e Express': 'backend',
  APIs: 'backend',
  'Bancos de dados': 'backend',
  'Full Stack': 'fullstack',
  'React Native': 'fullstack',
  'Low code e no code': 'fullstack',
  'Arquitetura de software': 'arquitetura',
  'Domain-Driven Design': 'arquitetura',
  Microsserviços: 'arquitetura',
  Cloud: 'infra',
  DevOps: 'infra',
  'Docker e Kubernetes': 'infra',
  'Entrevistas e system design': 'carreira',
}

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/\s+/gu, ' ')
    .trim()
    .toLowerCase()
}

const BY_NAME = new Map<string, SourceGroupId>(
  SOURCE_GROUPS.flatMap((group) => [
    [fold(group.id), group.id],
    [fold(group.label), group.id],
  ]),
)
const BY_FILE = new Map<string, SourceGroupId>(
  Object.entries(ACERVO_GROUPS).map(([file, group]) => [fold(file), group]),
)

/**
 * Written for "Outras" when the file's name alone would put the category in a group (Python.md,
 * Cloud.md): any group the app does not know reads as "Outras", this one says so on purpose.
 */
export const OTHERS_GROUP = 'outras'

/** The group a file gets from its name alone (a file of the collection); null for none. */
function nameGroup(pathOrName: string): SourceGroupId | null {
  const name = pathOrName.slice(pathOrName.lastIndexOf('/') + 1).replace(/\.md$/iu, '')
  return BY_FILE.get(fold(name)) ?? null
}

/** The group a category is shown in; null for "Outras". */
export function groupOf(file: GuideFile): SourceGroupId | null {
  const written = file.guide.group
  if (written !== undefined) return BY_NAME.get(fold(written)) ?? null
  return nameGroup(file.path)
}

/**
 * What to write as `group:` for the group chosen in a file at `pathOrName` (a path or a file name):
 * the group's id; for "Outras", OTHERS_GROUP when the name alone would put it in a group, else
 * null (no line, which reads as "Outras").
 */
export function groupToWrite(choice: SourceGroupId | null, pathOrName: string): string | null {
  if (choice !== null) return choice
  return nameGroup(pathOrName) === null ? null : OTHERS_GROUP
}

export function sourceGroup(id: SourceGroupId): SourceGroup {
  return SOURCE_GROUPS.find((group) => group.id === id) ?? SOURCE_GROUPS[0]
}

export interface GroupedGuides {
  /** Null for "Outras". */
  group: SourceGroup | null
  guides: GuideFile[]
}

/** The groups that have categories, in the page's order, "Outras" last; categories keep their order. */
export function groupGuides(guides: readonly GuideFile[]): GroupedGuides[] {
  const byGroup = new Map<SourceGroupId | null, GuideFile[]>()
  for (const guide of guides) {
    const id = groupOf(guide)
    const list = byGroup.get(id) ?? []
    list.push(guide)
    byGroup.set(id, list)
  }
  const grouped: GroupedGuides[] = []
  for (const group of SOURCE_GROUPS) {
    const list = byGroup.get(group.id)
    if (list !== undefined) grouped.push({ group, guides: list })
  }
  const others = byGroup.get(null)
  if (others !== undefined) grouped.push({ group: null, guides: others })
  return grouped
}
