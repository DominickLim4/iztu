// The words of the plugins' module the app needs before any of its code loads: its name, its
// section and rows in Configurações, its command and its panel's waiting texts. The rest is in
// ./strings, which loads with the screens.

export const pluginsLabels = {
  name: 'Plugins',
  section: {
    label: 'Plugins',
    lead: 'Pequenos programas guardados no cofre que acrescentam comandos e painéis ao app. Cada aparelho decide quais rodam.',
    tour: {
      title: 'Plugins',
      text: 'Instale, ligue e desligue plugins. Eles rodam isolados: sem internet e sem os dados guardados pelo app.',
    },
  },
  rows: {
    listTitle: 'Plugins do cofre',
    listText:
      'Ficam no cofre e acompanham você em outros aparelhos. Ligar vale só para este aparelho e pede sua permissão.',
    deviceTitle: 'Neste aparelho',
    deviceText:
      'Desligue todos de uma vez se algo parecer errado. Abrir o endereço do app terminado em #/?sem-plugins também abre sem nenhum.',
    isolationTitle: 'Isolamento dos plugins',
    isolationText:
      'Confere, neste aparelho, se um plugin fica sem internet, sem os dados do app e sem acesso à página. Se algo escapar, os plugins ficam desligados aqui.',
  },
  manage: 'Gerenciar plugins',
  codeTitle: (name: string) => `Código de ${name}`,
  home: {
    label: 'Plugins',
    description: 'O que os plugins ligados neste aparelho mostram no Início.',
  },
  loading: 'Abrindo o painel do plugin…',
  loadFailed: 'O painel do plugin não pôde ser aberto.',
} as const
