import type { TourStep } from '@/kernel'

// What the app shows of Flashcards before its screens are loaded: its name, its three commands in
// the palette and in "Novo", its balloon in the opening, its step among the first steps, its
// guide, and the lines of the pane while the screens arrive. Small on purpose: the first load
// carries it, never the screens' own texts (./strings); the menu's own words come with the menu.

export const decksLabels = {
  name: 'Flashcards',
  /** A pack found by name, beside its name in the palette. */
  found: 'Flashcards',
  goDecks: 'Ir para Flashcards',
  newDeck: 'Novo pacote de flashcards',
  newCategory: 'Nova categoria de flashcards',
  /** The words the palette also finds each command by, by its id. */
  keywords: {
    'nav.decks': ['flashcards', 'pacotes', 'cartoes', 'baralho', 'decks'],
    'decks.new': ['pacote', 'flashcards', 'novo', 'criar', 'cartoes', 'deck'],
    'decks.newCategory': ['categoria', 'flashcards', 'nova', 'pasta', 'pacotes'],
  },
  /** Its item of "Novo", and what Início's guide says it makes. */
  newItem: 'Pacote de flashcards',
  thing: 'um pacote de flashcards',
  /** Its balloon in the opening. */
  opening: 'Memorize com cartões de pergunta e resposta.',
  /** Its step among Início's first steps. */
  firstStep: 'Crie um pacote de flashcards',
  loading: 'Carregando os flashcards…',
  loadFailed: 'Não foi possível carregar os flashcards.',
}

/** Its guide, step by step (id 'decks', the area's: the guide a device has seen stays seen). */
export const decksTour: readonly TourStep[] = [
  {
    title: 'Pacotes de cartões',
    text: 'Cada pacote junta cartões de um assunto: a pergunta na frente, a resposta no verso. Os pacotes moram em categorias, como Programação › Python.',
    target: 'decks-library',
  },
  {
    title: 'Novo pacote',
    text: 'Dê um nome, escolha uma cor e comece a escrever os cartões.',
    target: 'decks-new',
  },
  {
    title: 'Buscar',
    text: 'Quando os pacotes forem muitos, busque pelo título aqui.',
    target: 'decks-search',
  },
  {
    title: 'Categorias',
    text: 'No menu ⋯, Nova categoria cria um lugar para agrupar pacotes do mesmo assunto.',
    target: 'decks-more',
  },
  {
    title: 'Estudar',
    text: 'Abra um pacote e clique em Estudar. Espaço vira o cartão; depois diga se acertou ou errou (teclas 1 e 2). Os cartões também entram na Revisão do dia.',
    target: null,
  },
]
