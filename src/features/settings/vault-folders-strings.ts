import type { ActionFailure } from '@/session'

// The words of "Pastas de cofre" (Configurações › Dados on the computer), loaded with that part
// only. A folder is named by its label (the name given on this device, or the folder's own name)
// and shown with its whole path, which is what the person recognizes.

const quoted = (name: string) => `“${name}”`

const notThere =
  'foi movida ou apagada, ou fica no Google Drive e ele não está aberto neste computador'

export const vaultFoldersStrings = {
  listLabel: 'Pastas de cofre guardadas neste computador',
  loading: 'Lendo as pastas…',
  inUse: 'Em uso',
  /** Under a kept folder the app cannot find a vault in now. */
  unreachable: 'Não encontrada agora',
  openAction: 'Abrir',
  openActionLabel: (name: string) => `Abrir ${name}`,
  opening: (name: string) => `Abrindo ${quoted(name)}; o app vai reiniciar…`,
  more: (name: string) => `Mais ações de ${name}`,
  rename: 'Renomear…',
  forget: 'Esquecer esta pasta…',
  keep: 'Guardar outra pasta…',
  choosing: 'Escolhendo…',
  pickFailed: 'A janela de escolher pasta não abriu. Tente de novo.',
  unreadable:
    'Não foi possível ler a lista de pastas guardadas neste computador. Para não estragar nada, o app não guarda, troca nem esquece pastas enquanto isso. A pasta em uso continua funcionando normalmente.',
  listFailed: 'O app não conseguiu ler a lista de pastas agora.',
  retry: 'Tentar de novo',
  cancel: 'Cancelar',
  unexpected: 'Algo deu errado e nada foi alterado. Tente de novo.',
  keptVault: (name: string) => `${quoted(name)} está na lista. Abra quando quiser.`,
  keptNew: (name: string) =>
    `${quoted(name)} virou um cofre novo, vazio, e está na lista. Abra quando quiser.`,
  renamed: (name: string) => `Nome salvo: ${quoted(name)}.`,
  forgotten: (name: string) =>
    `${quoted(name)} saiu da lista. A pasta e os arquivos dela continuam no computador.`,

  renameDialog: {
    title: (name: string) => `Renomear ${quoted(name)}`,
    body: 'O nome fica só neste computador; a pasta não muda de nome.',
    nameLabel: 'Nome',
    nameHint: (folder: string) => `Deixe vazio para voltar a ${quoted(folder)}.`,
    action: 'Salvar nome',
  },

  forgetDialog: {
    title: (name: string) => `Esquecer ${quoted(name)}?`,
    body: (name: string) =>
      `${quoted(name)} só sai desta lista. A pasta e todos os arquivos dela continuam no computador, do jeito que estão; nada é apagado.`,
    again: 'Para voltar a usá-la, é só guardá-la de novo.',
    action: 'Esquecer pasta',
    folder: 'Pasta',
  },
}

/** The kept folder a refusal is about (`failure.folder`), as the list shows it. */
export interface FolderTwin {
  label: string
  /** Whether it is the folder in use. */
  open: boolean
  /** Whether it is the very folder the change was about (not another copy of its vault). */
  same: boolean
}

const refusedKeep = 'Nada foi guardado.'
const stayed = 'O app continua na pasta em uso.'

/**
 * What a failed change of the kept folders says, in the words of the change: keeping a picked
 * folder, opening a kept one, forgetting one or renaming one. `label` is the folder the change
 * was about; `twin`, the kept folder an 'already-kept' refusal names (null when not on screen).
 */
export function folderVaultFailure(
  failure: ActionFailure,
  change: 'keep' | 'open' | 'forget' | 'rename',
  label: string,
  twin: FolderTwin | null = null,
): string {
  const named = quoted(label)
  switch (failure.kind) {
    case 'folder':
      if (failure.problem === 'unsaved') {
        return 'Há texto que ainda não foi salvo. Espere salvar, ou desfaça a última mudança, e tente de novo.'
      }
      return `${named} já tem outros arquivos. Escolha uma pasta vazia, ou uma pasta onde seus estudos já estão. ${refusedKeep}`
    case 'vaults':
      switch (failure.refusal) {
        case 'registry-unreadable':
          return vaultFoldersStrings.unreadable
        case 'active':
          return 'A pasta em uso não sai da lista. Abra outra pasta antes.'
        case 'not-kept':
          return `${named} não está mais na lista.`
        case 'already-kept':
          if (twin === null) {
            return change === 'keep'
              ? `Essa pasta, ou outra com o mesmo cofre, já está na lista. ${refusedKeep}`
              : `O cofre de ${named} já está em outra pasta da lista. ${stayed}`
          }
          if (twin.same) {
            return twin.open
              ? `${named} já é a pasta em uso. ${refusedKeep}`
              : `${named} já está na lista. ${refusedKeep}`
          }
          return change === 'keep'
            ? `O cofre dessa pasta já está na lista, em ${quoted(twin.label)}: são cópias do mesmo cofre. ${refusedKeep}`
            : `O cofre de ${named} é o mesmo de ${quoted(twin.label)}: são cópias de uma mesma pasta. Esqueça uma delas da lista. ${stayed}`
      }
      break
    case 'storage':
      if (change === 'rename') return 'O nome não pôde ser guardado neste computador.'
      switch (failure.code) {
        case 'not-found':
          return change === 'open'
            ? `${named} não foi encontrada: ${notThere}. ${stayed}`
            : `${named} não foi encontrada: ${notThere}. ${refusedKeep}`
        case 'unavailable':
          return change === 'open'
            ? `${named} não tem mais os dados do Iztu, ou eles estão danificados. ${stayed}`
            : `Escolha a pasta de novo na janela do sistema. ${refusedKeep}`
        default:
          return change === 'open'
            ? `O app não conseguiu gravar qual pasta usar. ${stayed}`
            : 'O app não conseguiu gravar a lista de pastas. Nada foi alterado.'
      }
    case 'busy':
      return 'O app ainda está terminando outra tarefa. Espere ela acabar e tente de novo.'
    case 'not-ready':
      return 'Seus dados ainda não foram abertos. Tente de novo em seguida.'
    case 'archive':
    case 'unexpected':
      break
  }
  return vaultFoldersStrings.unexpected
}
