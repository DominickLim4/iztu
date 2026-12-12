// Diagnóstico do aparelho (Configurações › Sobre): loaded with the screen, never in the first page.
export const diagnosticsStrings = {
  measure: 'Medir',
  measureAgain: 'Medir de novo',
  copy: 'Copiar resultado',
  intro: 'Leva alguns segundos. Depois, “Copiar resultado” põe o texto na área de transferência.',
  measuring: 'Medindo… leva alguns segundos.',
  measured: (when: string, failed: number) =>
    failed === 0
      ? `Medido em ${when}. Tudo funcionou.`
      : `Medido em ${when}. ${String(failed)} ${failed === 1 ? 'medida não funcionou' : 'medidas não funcionaram'}.`,
  resultsLabel: 'Resultado do diagnóstico',
  waiting: 'Na fila',
  running: 'Medindo…',
  copied: 'Resultado copiado. Cole na conversa.',
  copyFailed:
    'O navegador não deixou copiar. O texto está selecionado abaixo: copie pelo menu do navegador (toque longo, ou o botão direito do mouse).',
  reportLabel: 'Texto do resultado',
  keptTitle: 'O que fica neste navegador',
  keptText:
    'A chave de teste fica guardada para a próxima medição dizer se ela sobreviveu ao fechar o app e reiniciar o aparelho. Nada sai do aparelho.',
  clear: 'Apagar dados do diagnóstico',
  clearTitle: 'Apagar dados do diagnóstico?',
  clearText:
    'Apaga a chave e a pasta de teste deste navegador. A próxima medição cria uma chave nova. Seus estudos não mudam.',
  cleared: 'Dados do diagnóstico apagados.',
  clearFailed: (error: string) => `Não foi possível apagar os dados do diagnóstico: ${error}.`,
} as const
