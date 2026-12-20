import type { VaultPath } from '@/platform/types'
import { joinPath, pathKey } from '@/vault/paths'
import type { SeedGuide } from '@/vault/sources'
import type { StudyField } from '@/vault/study-field'
import { SOURCES_FOLDER } from './places'

// The ready-made collections the Acervos panel offers, as a list: another collection is one more
// entry, with no change to the screen. Each one's categories come on demand (the panel asks when
// it opens): nothing of them is in the first load, nor in Fontes' own screen.

export interface Acervo {
  id: string
  name: string
  description: string
  /** The answer of the opening ("O que você estuda?") it is suggested for. */
  suggestedFor: StudyField | null
  categories: () => Promise<readonly SeedGuide[]>
}

export const ACERVOS: readonly Acervo[] = [
  {
    id: 'desenvolvimento',
    name: 'Desenvolvimento de software',
    description:
      'Cursos, vídeos, livros e lugares para praticar, do primeiro código a arquitetura, nuvem e entrevistas.',
    suggestedFor: 'software',
    categories: () => import('./acervo').then((loaded) => loaded.ACERVO),
  },
]

export interface AcervoState {
  /** 'add': none of its categories is in fontes/; 'partial': some are; 'added': all are. */
  status: 'add' | 'partial' | 'added'
  categories: number
  links: number
  /** Categories whose file's name is free in fontes/: what "Adicionar" would write. */
  missing: number
}

/**
 * What a collection is in a vault whose fontes/ holds `taken` (any file, guide or not): a name
 * already used counts as there, whatever the file holds, since it is never written over.
 */
export function acervoState(seeds: readonly SeedGuide[], taken: Iterable<VaultPath>): AcervoState {
  const used = new Set<string>()
  for (const path of taken) used.add(pathKey(path))
  let missing = 0
  let links = 0
  for (const seed of seeds) {
    for (const section of seed.sections ?? []) links += section.links.length
    if (!used.has(pathKey(joinPath(SOURCES_FOLDER, `${seed.file}.md`)))) missing++
  }
  const status = missing === 0 ? 'added' : missing === seeds.length ? 'add' : 'partial'
  return { status, categories: seeds.length, links, missing }
}
