import type { HealthKindTexts } from '@/kernel'
import type { CoreHealthKind, HealthGroup } from '@/vault'

const num = new Intl.NumberFormat('pt-BR')

/** The words of the kinds the modules report, by kind, as their definitions give them. */
export type AreaTexts = ReadonlyMap<string, HealthKindTexts>

export const NO_AREAS: AreaTexts = new Map()

export interface KindWords {
  /** The section's heading. */
  title: string
  one: string
  many: string
  /** What the section lists and why it matters, in one sentence. */
  about: string
}

/** The words of the core's kinds; the modules' come from their definitions (AreaTexts). */
export const kindWords: Record<CoreHealthKind, KindWords> = {
  'broken-link': {
    title: 'Links quebrados',
    one: 'link quebrado',
    many: 'links quebrados',
    about:
      'Links que não levam a nenhum arquivo. Crie a nota que falta ou corrija o nome no texto.',
  },
  orphan: {
    title: 'Notas soltas',
    one: 'nota solta',
    many: 'notas soltas',
    about:
      'Notas sem nenhum link de entrada nem de saída. Diário, blog, roadmaps, categorias de Fontes, os cursos e aulas guardados em courses/, problemas, flashcards, leituras e temas de questões ficam de fora.',
  },
  'broken-card': {
    title: 'Cartões com defeito',
    one: 'cartão com defeito',
    many: 'cartões com defeito',
    about: 'Blocos de cartão que a revisão não consegue usar até serem corrigidos.',
  },
  'duplicate-card': {
    title: 'Cartões repetidos',
    one: 'cartão repetido',
    many: 'cartões repetidos',
    about: 'O mesmo cartão escrito em mais de um lugar. Ele é revisado uma vez só.',
  },
  'empty-file': {
    title: 'Arquivos vazios',
    one: 'arquivo vazio',
    many: 'arquivos vazios',
    about: 'Arquivos sem nenhum conteúdo.',
  },
}

/** For a kind no module gave words to: said, not hidden. */
const otherKind: KindWords = {
  title: 'Outros achados',
  one: 'outro achado',
  many: 'outros achados',
  about: 'Achados de uma área do app.',
}

/** The words of a kind: the core's, else those its module gives. */
export function wordsOf(kind: string, areas: AreaTexts): KindWords {
  return Object.hasOwn(kindWords, kind)
    ? kindWords[kind as CoreHealthKind]
    : (areas.get(kind) ?? otherKind)
}

function counted(group: HealthGroup, areas: AreaTexts): string {
  const words = wordsOf(group.kind, areas)
  return `${num.format(group.count)} ${group.count === 1 ? words.one : words.many}`
}

function joined(parts: readonly string[]): string {
  if (parts.length <= 1) return parts.join('')
  return `${parts.slice(0, -1).join(', ')} e ${parts.at(-1) ?? ''}`
}

/** The screen's one sentence, said from the report: the kinds with most findings first. */
export function healthSummary(groups: readonly HealthGroup[], areas: AreaTexts = NO_AREAS): string {
  const total = groups.reduce((sum, group) => sum + group.count, 0)
  if (total === 0) return 'Tudo em ordem.'
  const largest = [...groups].sort((a, b) => b.count - a.count)
  const head = total === 1 ? 'Uma coisa para arrumar' : `${num.format(total)} coisas para arrumar`
  const say = (group: HealthGroup) => counted(group, areas)
  if (largest.length <= 3) return `${head}: ${joined(largest.map(say))}.`
  const named = largest.slice(0, 2)
  const rest = total - named.reduce((sum, group) => sum + group.count, 0)
  return `${head}: ${named.map(say).join(', ')} e mais ${num.format(rest)}.`
}

export function lineText(line: number): string {
  return `Linha ${num.format(line + 1)}`
}

/** Files a link names that are not notes: offering to create a note for them would be wrong. */
const NOT_A_NOTE =
  /\.(?:png|jpe?g|gif|webp|svg|avif|bmp|ico|pdf|excalidraw|mp3|mp4|webm|ogg|wav|zip|json|txt|csv)$/iu

/** A broken link "Criar a nota" fits: a link (not an embed) to what would be a note. */
export function canCreateNote(link: { target: string; embed: boolean }): boolean {
  if (link.embed || link.target.trim() === '') return false
  return !NOT_A_NOTE.test(link.target.trim())
}

export const healthStrings = {
  title: 'Saúde dos dados',
  quiet:
    'Tirado do que o app já sabe das suas notas, sem abrir nenhum arquivo. Nada muda sem você clicar.',
  calm: 'Links, notas soltas, cartões, arquivos vazios, problemas, roadmaps e leituras: nada a arrumar.',
  count: (n: number) => num.format(n),
  createNote: 'Criar a nota',
  createNoteLabel: (target: string, title: string) =>
    `Criar a nota “${target}”, citada em ${title}`,
  wants: (target: string) => `Procura “${target}”`,
  embed: (target: string) => `Mostra “${target}”`,
  inFolder: (folder: string) => (folder === '' ? 'Na raiz' : `Em ${folder}`),
  cardId: (id: string) => `Cartão ${id}`,
  showAll: (n: number) => `Mostrar todos (${num.format(n)})`,
  loading: 'Conferindo seus dados…',
  building: (done: number, total: number) =>
    `Lendo seus dados: ${num.format(done)} de ${num.format(total)}…`,
  loadError: 'Não foi possível conferir seus dados.',
  retry: 'Tentar de novo',
}
