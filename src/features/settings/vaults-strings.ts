// The words of "Cofres neste navegador" (Configurações › Dados), loaded with that part only.

const quoted = (name: string) => `“${name}”`

export const vaultsStrings = {
  listLabel: 'Cofres guardados neste navegador',
  loading: 'Lendo os cofres…',
  open: 'Aberto',
  createdOn: (date: string) => `Criado em ${date}`,
  createdUnknown: 'Sem data de criação',
  /** Under a vault with no name of its own: its label is the day it was made. */
  unnamed: 'Ainda sem nome',
  openAction: 'Abrir',
  openActionLabel: (name: string) => `Abrir ${name}`,
  opening: (name: string) => `Abrindo ${quoted(name)} em todas as abas…`,
  more: (name: string) => `Mais ações de ${name}`,
  rename: 'Renomear…',
  exportOne: 'Fazer cópia de segurança',
  forget: 'Apagar este cofre…',
  newVault: 'Novo cofre',
  moreVaults: 'Mais opções de cofres',
  importNew: 'Importar como novo cofre…',
  fileLabel: 'Arquivo da cópia para importar como novo cofre',
  reading: 'Lendo o arquivo…',
  unreadable:
    'Não foi possível ler a lista de cofres deste navegador. Para não estragar nada, o app não cria, troca nem apaga cofres enquanto isso. O cofre aberto continua funcionando normalmente.',
  listFailed: 'O navegador não deixou ler a lista de cofres agora.',
  retry: 'Tentar de novo',
  exported: (fileName: string) => `Cópia salva: ${fileName}`,
  renamed: (name: string) => `Nome salvo: ${quoted(name)}.`,
  forgotten: (name: string) => `${quoted(name)} foi apagado deste navegador.`,
  alreadyKeptUnknown: 'Esse cofre já está neste navegador. Nada foi criado.',
  quota: 'Não há espaço livre neste navegador. Nada foi alterado.',
  unexpected: 'Algo deu errado e nada foi alterado. Tente de novo.',
  cancel: 'Cancelar',
  nameNotKept:
    'O cofre foi criado e aberto, mas o nome não pôde ser guardado neste navegador. Renomeie quando quiser.',

  create: {
    title: 'Novo cofre',
    body: 'Um cofre vazio, separado dos outros. Ele abre assim que for criado, em todas as abas; os outros continuam guardados aqui.',
    nameLabel: 'Nome',
    nameHint: (derived: string) => `Opcional. Sem nome, ele aparece como ${quoted(derived)}.`,
    action: 'Criar e abrir',
  },

  renameDialog: {
    title: (name: string) => `Renomear ${quoted(name)}`,
    body: 'O nome fica só neste navegador; o cofre não muda.',
    nameLabel: 'Nome',
    nameHint: (derived: string) => `Deixe vazio para voltar a ${quoted(derived)}.`,
    action: 'Salvar nome',
  },

  importDialog: {
    title: 'Importar como novo cofre?',
    body: 'A cópia vira mais um cofre neste navegador e abre em todas as abas. Os cofres que já estão aqui não mudam.',
    action: 'Importar e abrir',
    file: 'Arquivo',
    contents: 'Conteúdo',
    createdAt: 'Começado em',
    busyNote: 'Arquivos grandes levam alguns segundos; não feche esta aba.',
  },

  alreadyKept: (name: string, open: boolean) =>
    open
      ? `Esse cofre já está neste navegador: é ${quoted(name)}, o que está aberto. Nada foi criado.`
      : `Esse cofre já está neste navegador, como ${quoted(name)}. Nada foi criado.`,
  alreadyKeptOpen: (name: string) => `Abrir ${quoted(name)}`,

  forgetDialog: {
    title: (name: string) => `Apagar ${quoted(name)}?`,
    body: (name: string) =>
      `Tudo o que está em ${quoted(name)} será apagado deste navegador, para sempre. Os outros cofres não mudam.`,
    keep: 'Se quiser guardar o que está nele, faça uma cópia de segurança antes.',
    action: 'Apagar cofre',
    exportFirst: 'Fazer cópia antes',
  },
}
