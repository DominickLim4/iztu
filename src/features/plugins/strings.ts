// The words of the plugins' screens: Configurações › Plugins, the consent, a plugin's panel and
// the self-test. Loaded with them, never in the first load (./labels has what that needs).

const list = (items: readonly string[]): string => {
  if (items.length <= 1) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} e ${items.at(-1) ?? ''}`
}

export const pluginStrings = {
  states: {
    invalid: 'Com problema',
    off: 'Desligado',
    changed: 'O código mudou',
    held: 'Parado neste aparelho',
    waiting: 'Ligando…',
    starting: 'Ligando…',
    running: 'Ligado',
    stopped: 'Parou',
    changedReason:
      'O plugin mudou desde que você o ligou. Revise o que ele pede para ligar de novo.',
    pageOff:
      'Este endereço abriu o app sem plugins (#/?sem-plugins). Recarregue sem ele para ligá-los.',
    deviceOff: 'Os plugins estão desligados neste aparelho.',
    probeFailed: (check: string) =>
      `O autoteste de isolamento falhou neste aparelho${check === '' ? '' : ` (${check})`}: por segurança, nenhum plugin roda aqui.`,
  },
  version: (version: string) => `versão ${version}`,
  listLabel: 'Plugins do cofre',
  empty: {
    title: 'Nenhum plugin no cofre',
    text: 'Instale um a partir da pasta dele ou de um .zip. Nada roda até você ligar.',
  },
  readFailed: 'Os plugins do cofre não puderam ser lidos.',
  install: {
    folder: 'Instalar de uma pasta…',
    zip: 'Instalar de um .zip…',
    folderLabel: 'Pasta do plugin',
    zipLabel: 'Arquivo .zip do plugin',
    reading: 'Lendo o plugin…',
    unreadable: 'Os arquivos escolhidos não puderam ser lidos.',
    done: (name: string) => `${name} foi instalado. Ligue quando quiser.`,
    replaced: (name: string) => `${name} foi atualizado. Revise o que ele pede para ligar de novo.`,
    refused: (reason: string) => `O plugin não foi instalado. ${reason}`,
    replaceTitle: (name: string) => `Substituir ${name}?`,
    replaceText:
      'O cofre já tem um plugin com este id. A versão nova entra no lugar dela e precisa da sua permissão de novo neste aparelho.',
    replaceConfirm: 'Substituir',
  },
  actions: {
    enable: 'Ligar…',
    review: 'Revisar e ligar…',
    disable: 'Desligar',
    restart: 'Ligar de novo',
    openPanel: 'Abrir painel',
    more: (name: string) => `Mais ações de ${name}`,
    remove: 'Remover…',
    removeTitle: (name: string) => `Remover ${name}?`,
    removeText:
      'O plugin sai do cofre e vai para a Lixeira, de onde pode ser restaurado. Em cada aparelho ele para de rodar.',
    removeConfirm: 'Mover para a Lixeira',
    removed: (name: string) => `${name} foi para a Lixeira.`,
    removeFailed: 'O plugin não pôde ser removido.',
    enabled: (name: string) => `${name} foi ligado neste aparelho.`,
    disabled: (name: string) => `${name} foi desligado neste aparelho.`,
  },
  device: {
    allOff: 'Desligar todos os plugins neste aparelho',
    allOn: 'Ligar os plugins de novo neste aparelho',
    offNow:
      'Os plugins estão desligados neste aparelho. Os que você ligou voltam quando você ligá-los de novo.',
    onNow: 'Os plugins que você ligou rodam neste aparelho.',
    pageOff:
      'Este endereço abriu o app sem plugins (#/?sem-plugins): nenhum roda até você recarregar sem ele.',
  },
  consent: {
    title: (name: string) => `Ligar ${name} neste aparelho?`,
    changedTitle: (name: string) => `${name} mudou`,
    lead: (name: string, version: string) => `${name} ${version} pede para:`,
    changedLead:
      'O código do plugin mudou desde que você o ligou (por uma atualização, pela sincronização ou por outro programa). Ele só volta a rodar se você permitir de novo.',
    newMark: 'novo',
    dropped: (items: readonly string[]) => `Não pede mais: ${list(items)}.`,
    never:
      'Um plugin nunca acessa a internet, os dados que o app guarda no aparelho nem a pasta .studydom do cofre. Ele roda isolado do app, e você pode desligá-lo a qualquer momento.',
    only: 'Vale só para este aparelho e para este código: se o plugin mudar, o app pergunta de novo.',
    from: 'Instale só plugins de quem você confia.',
    confirm: 'Ligar',
    cancel: 'Cancelar',
    noPermissions: 'Nenhuma permissão: o plugin roda, mas não alcança nada do app.',
  },
  permissions: {
    commands: 'Acrescentar comandos à paleta, com o nome dele',
    panel: 'Mostrar um painel próprio, com o nome dele em cima',
    notesRead: (items: readonly string[]) =>
      items.includes('')
        ? 'Ler todas as suas notas'
        : items.length === 1
          ? 'Ler as notas desta pasta:'
          : 'Ler as notas destas pastas:',
    notesWrite: (items: readonly string[]) =>
      items.includes('')
        ? 'Criar e alterar notas em qualquer pasta'
        : items.length === 1
          ? 'Criar e alterar notas desta pasta:'
          : 'Criar e alterar notas destas pastas:',
    readFolders: 'Pastas que ele lê',
    writeFolders: 'Pastas em que ele grava',
    writeDetail:
      'A versão anterior de cada nota alterada fica na Lixeira. Acima de 20 notas de uma vez, o app pergunta a você antes.',
    log: 'Registrar eventos próprios no histórico do cofre',
    settings: 'Guardar a configuração dele no cofre',
    home: 'Mostrar um bloco no Início',
    blocks: (items: readonly string[]) => `Desenhar blocos de código em ${list(items)} nas notas`,
    later: 'ainda não disponível nesta versão do app',
  },
  panel: {
    tag: 'Plugin',
    noneTitle: 'Nenhum painel aberto',
    noneText: 'Abra o painel de um plugin pela paleta de comandos.',
    notRunningTitle: (name: string) => `${name} não está ligado`,
    notRunningText: 'Ligue o plugin em Configurações › Plugins para ver o painel dele.',
    waitingTitle: 'O plugin ainda não mostrou nada aqui',
    waitingText: 'O painel aparece quando o plugin o desenhar.',
    toSettings: 'Abrir Configurações › Plugins',
    outsideLink: 'nota fora das pastas do plugin',
    frameLabel: (name: string) => `Painel do plugin ${name}`,
  },
  probe: {
    never: 'Ainda não rodou neste aparelho. Roda sozinho antes do primeiro plugin.',
    passed: (when: string, checks: number) =>
      `Passou em ${when}: ${String(checks)} verificações, nada escapou.`,
    failed: (when: string) =>
      `Falhou em ${when}. Por segurança, nenhum plugin roda neste aparelho.`,
    otherVersion: 'Rodou em outra versão do app; roda de novo antes do próximo plugin.',
    run: 'Conferir agora',
    running: 'Conferindo o isolamento…',
    failedList: 'O que escapou',
  },
  write: {
    title: (name: string) => `${name} quer alterar mais notas`,
    lead: (name: string, written: number, command: boolean) =>
      command
        ? `Neste comando, ${name} já criou ou alterou ${String(written)} notas e quer seguir.`
        : `Na última hora, ${name} já criou ou alterou ${String(written)} notas por conta própria e quer seguir.`,
    nextLabel: 'Próxima nota',
    allow: (more: number) =>
      `Permitir deixa o plugin criar ou alterar até mais ${String(more)} notas desta vez. A versão anterior de cada uma fica na Lixeira.`,
    refuse: 'Não permitir: o plugin não grava mais nenhuma nota desta vez.',
    confirm: (more: number) => `Permitir mais ${String(more)}`,
    cancel: 'Não permitir',
  },
  notice: (name: string, message: string) => `${name}: ${message}`,
  openPanel: (name: string) => `${name}: Abrir painel`,
  stoppedNotice: (name: string) => `${name} parou. Veja o motivo em Configurações › Plugins.`,
  commandFailed: (name: string, detail: string) =>
    `${name}: o comando falhou.${detail === '' ? '' : ` ${detail}`}`,
} as const
