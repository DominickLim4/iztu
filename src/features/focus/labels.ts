// What the focus timer says before its code is loaded: its name (also the group of its commands in
// the palette), its commands and the line said when one starts a session. The timer's own texts
// come with its code (./strings).

/** The module; also the start of its commands' ids ('focus.start'), which never change. */
export const FOCUS_ID = 'focus'

/** The length of a session started from the palette, in minutes. */
export const PALETTE_MINUTES = 25

export const focusLabels = {
  name: 'Foco',
  commands: {
    start: {
      title: 'Iniciar foco',
      keywords: ['foco', 'pomodoro', 'timer', 'concentrar', 'iniciar'],
    },
    pause: 'Pausar foco',
    resume: 'Retomar foco',
    toggleKeywords: ['foco', 'pausar', 'retomar', 'timer'],
    stop: {
      title: 'Encerrar foco',
      keywords: ['foco', 'encerrar', 'parar', 'timer'],
    },
  },
  started: (minutes: number) => `Sessão de foco de ${String(minutes)} min iniciada.`,
} as const
