import type { TourStep } from '@/kernel'

// What the app shows of Revisão before its screens are loaded: its name, its count in the
// navigation, its two commands in the palette, its step among the first steps, its part of
// Início's greeting, its guide, and the lines of the pane while the screen arrives. Small on
// purpose: the first load carries it, never the session's own texts (./strings); the menu's own
// words come with the menu.

const number = (n: number) => n.toLocaleString('pt-BR')

/** Binds a number to its noun, so a narrow line never breaks between them ("1 / revisão"). */
const NBSP = '\u00a0'

export const reviewLabels = {
  name: 'Revisão',
  /** What the area is for, in the opening's list of areas. */
  about: 'Revise no dia certo para não esquecer.',
  goReview: 'Ir para Revisão',
  startReview: 'Começar revisão',
  /** The words the palette also finds each command by, by its id. */
  keywords: {
    'nav.review': ['revisao', 'revisar', 'cartoes', 'flashcards', 'review'],
    'review.start': ['revisao', 'revisar', 'comecar', 'cartoes', 'sessao', 'review'],
  },
  /** What its count in the navigation adds to its name for a screen reader. */
  countSpoken: (n: number) =>
    `${number(n)} ${n === 1 ? 'revisão para hoje' : 'revisões para hoje'}`,
  /** Its part of Início's greeting: "12 revisões". */
  greeting: (n: number) => `${number(n)}${NBSP}${n === 1 ? 'revisão' : 'revisões'}`,
  /** Its step among Início's first steps. */
  firstStep: 'Faça uma revisão',
  loading: 'Carregando a revisão…',
  loadFailed: 'Não foi possível carregar a revisão.',
}

/** Its guide, step by step (id 'review', the area's: the guide a device has seen stays seen). */
export const reviewTour: readonly TourStep[] = [
  {
    title: 'O que revisar hoje',
    text: 'Vencidos são cartões que já está na hora de lembrar. Novos ainda não foram vistos. Feitos hoje conta o que você já revisou.',
    target: 'review-counts',
  },
  {
    title: 'Começar',
    text: 'Quando houver algo na fila, clique em Começar revisão ou aperte Enter. Quando não houver, aqui aparece o dia da próxima.',
    target: 'review-start',
  },
  {
    title: 'Como é uma revisão',
    text: 'Leia a pergunta, tente lembrar e aperte Espaço para ver a resposta. Depois diga como foi: De novo, Difícil, Bom ou Fácil (teclas 1 a 4).',
    target: null,
  },
  {
    title: 'De onde vêm os cartões',
    text: 'Dos seus pacotes de flashcards, dos cartões escritos dentro das notas (digite /Cartão numa nota) e dos problemas para refazer. O que você lembra bem volta mais tarde; o que esquece volta logo.',
    target: null,
  },
]
