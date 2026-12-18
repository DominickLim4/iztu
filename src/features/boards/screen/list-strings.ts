import type { LinkWay, ObjectKind } from './list-model'

// Texts of a board's list view (pt-BR); the choice between it and the canvas is in board-view.ts.

const count = new Intl.NumberFormat('pt-BR')
const and = new Intl.ListFormat('pt-BR', { type: 'conjunction' })

const objects = (n: number) => (n === 1 ? '1 objeto' : `${count.format(n)} objetos`)
const frames = (n: number) => (n === 1 ? '1 moldura' : `${count.format(n)} molduras`)
const arrows = (n: number) => (n === 1 ? '1 seta' : `${count.format(n)} setas`)

export const listStrings = {
  region: (board: string) => `Objetos do quadro ${board}`,
  /** "8 objetos, 2 molduras e 3 setas"; only what the board has. */
  summary: (counts: { objects: number; frames: number; arrows: number }) =>
    and.format([
      objects(counts.objects),
      ...(counts.frames === 0 ? [] : [frames(counts.frames)]),
      ...(counts.arrows === 0 ? [] : [arrows(counts.arrows)]),
    ]),
  boardEmpty: 'Nada neste quadro ainda. Volte ao quadro para criar post-its, textos e setas.',
  outside: 'Fora de molduras',
  unnamedFrame: 'Moldura sem nome',
  frameCount: objects,
  frameEmpty: 'Nenhum objeto dentro desta moldura.',
  kind: {
    sticky: 'Post-it',
    text: 'Texto',
    shape: 'Forma',
    code: 'Código',
    ink: 'Desenho à mão',
    note: 'Nota',
    image: 'Imagem',
    drawing: 'Desenho',
    board: 'Quadro',
    file: 'Arquivo',
    link: 'Link',
  } satisfies Record<ObjectKind, string>,
  /** The name of an object that says nothing, where an arrow points at it. */
  empty: (kind: ObjectKind): string => {
    switch (kind) {
      case 'sticky':
        return 'Post-it vazio'
      case 'shape':
        return 'Forma vazia'
      case 'code':
        return 'Código vazio'
      default:
        return 'Texto vazio'
    }
  },
  noText: 'Sem texto',
  /** JSON Canvas' preset colours, as the theme's hues show them. */
  color: {
    '1': 'Vermelho',
    '2': 'Laranja',
    '3': 'Amarelo',
    '4': 'Verde',
    '5': 'Turquesa',
    '6': 'Roxo',
  } as Readonly<Record<string, string>>,
  customColor: 'Cor própria',
  shape: {
    rect: 'Retângulo',
    round: 'Retângulo arredondado',
    ellipse: 'Elipse',
    diamond: 'Losango',
    parallelogram: 'Paralelogramo',
  } as const,
  links: (name: string) => `Setas de ${name}`,
  /** The mark shown before the other end of an arrow. */
  wayMark: { to: '→', from: '←', both: '↔', line: '—' } satisfies Record<LinkWay, string>,
  /** What a screen reader hears in place of the mark. */
  wayWords: {
    to: 'aponta para',
    from: 'vem de',
    both: 'nos dois sentidos com',
    line: 'linha até',
  } satisfies Record<LinkWay, string>,
  looseEnd: 'um ponto vazio do quadro',
  show: 'Mostrar no quadro',
  /** The button's whole name for a screen reader: which object it shows. */
  showLabel: (name: string) => `Mostrar no quadro: ${name}`,
  more: (n: number) => `Mostrar mais ${count.format(n)}`,
  shown: (shown: number, total: number) =>
    `Mostrando ${count.format(shown)} de ${count.format(total)} objetos`,
} as const
