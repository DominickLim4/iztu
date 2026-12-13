// What "Fechar o dia" says before its dialog or its block is loaded: its name, its command, its
// block's name in "Organizar Início", and what the app's status line says of it. The dialog's own
// texts and the block's sentences come with them (./strings).

export const dayCloseLabels = {
  name: 'Fechar o dia',
  command: {
    title: 'Fechar o dia',
    /** The palette's group it has always been in, with "Organizar Início". */
    group: 'Início',
    keywords: ['fechar', 'dia', 'fechamento', 'resumo', 'como foi', 'diário', 'fim do dia'],
  },
  block: {
    name: 'Fechar o dia',
    description: 'O resumo do dia e um espaço para dizer como foi; aparece mais à noite.',
  },
  closed: 'Dia fechado. O resumo está na nota de hoje.',
  openDaily: 'Abrir a nota de hoje',
  loadFailed: 'Não foi possível abrir o fechamento do dia.',
} as const
