// What the app shows of Estudar agora before its code is loaded: its name, its address, its command
// in the palette, the commands of a session going on (registered by the strip, whose code comes on
// demand), its block on Início and the lines of the pane while the screen arrives. Small on
// purpose: the first load carries it, never the session's own texts (./strings).

export const STUDY_ID = 'study'
/** The first segment of its address, '#/estudar', as it has always been. */
export const STUDY_SLUG = 'estudar'
/** Its block on Início, under the id the vault already keeps in `home.blocks`. */
export const STUDY_NOW_BLOCK = 'study-now'

/**
 * The session of a vault kept on this device (see parseStudyState), so a reload finds it where it
 * was; deleted when its summary is dismissed. The vault id is the one of `.studydom/vault.json`.
 * Never changes: a session going on survives an update.
 */
export function studySessionKey(vaultId: string): string {
  return `study-session:${vaultId}`
}

export const studyLabels = {
  name: 'Estudar agora',
  next: 'Próxima etapa do estudo',
  skip: 'Pular etapa do estudo',
  back: 'Voltar à etapa do estudo',
  end: 'Encerrar sessão de estudo',
  /** The words the palette also finds each command by, by its id. */
  keywords: {
    'nav.study': ['estudar', 'agora', 'sessao', 'guiada', 'comecar', 'revisao', 'aula'],
    'study.next': ['estudar', 'etapa', 'proxima', 'pular', 'sessao'],
    'study.back': ['estudar', 'etapa', 'voltar', 'sessao'],
    'study.end': ['estudar', 'encerrar', 'parar', 'sessao'],
  },
  /** Its block in "Organizar Início" and the button in it. */
  block: {
    name: 'Estudar agora',
    description: 'O botão que monta uma sessão com revisões, um problema e a próxima aula.',
    button: 'Estudar agora',
    hint: 'Revisões, um problema e a próxima aula, uma etapa de cada vez.',
  },
  loading: 'Carregando a sessão de estudo…',
  loadFailed: 'Não foi possível carregar a sessão de estudo.',
  retry: 'Tentar de novo',
}
