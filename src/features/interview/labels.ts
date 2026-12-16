// What the app shows of the training for interviews before its screen is loaded: its name, its
// commands, its guide, the lines of the pane while the screen arrives. Small on purpose: the first
// load carries it (through ./module), never the screen's own texts (./strings).
export const interviewLabels = {
  name: 'Entrevistas',
  /** What the area is for, in the opening's list of areas. */
  about: 'Treine para entrevistas técnicas, com tempo marcado.',
  goInterview: 'Ir para Entrevistas',
  reviewMisses: 'Rever erros do treino',
  keywords: {
    go: ['entrevista', 'treino', 'simulado', 'começar'],
    review: ['rever', 'erros', 'errei'],
  },
  /** Its guide, step by step. */
  tour: {
    choose: {
      title: 'Monte o treino',
      text: 'Dificuldade, linguagem e de 3 a 10 perguntas; no fim, um desafio de código.',
    },
    history: {
      title: 'Histórico e erros',
      text: 'Cada treino fica aqui. O que você errar volta em Rever erros e na Revisão.',
    },
    keys: {
      title: 'Durante o treino',
      text: 'Setas, 1 a 9 ou A a J escolhem; Enter responde. Ao sair, o treino fica pausado.',
    },
  },
  loading: 'Abrindo o treino…',
  loadFailed: 'Não foi possível abrir o treino.',
}
