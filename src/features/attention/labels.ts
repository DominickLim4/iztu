// What the attention mode says before its code is loaded: its name (also the group of its commands
// in the palette), its button, its commands and its row in Configurações › Acessibilidade. The
// mode's own texts come with its code (./strings).

export const ATTENTION_ID = 'attention'

export const attentionLabels = {
  /** Also the button's word. */
  name: 'Atenção',
  onTip: 'Modo Atenção: ligado',
  offTip: 'Modo Atenção: desligado',
  commands: {
    turnOn: 'Ligar o modo Atenção',
    turnOff: 'Desligar o modo Atenção',
    toggleKeywords: ['atencao', 'tdah', 'foco', 'modo', 'enxuta', 'distracao'],
    setStep: 'Definir o próximo passo',
    stepKeywords: ['passo', 'proximo', 'tarefa', 'agora', 'atencao'],
    showMenuBar: 'Mostrar a barra de menus',
    menuBarKeywords: ['barra de menus', 'menu', 'navegacao', 'atencao'],
  },
  settings: {
    title: 'Apoio à atenção (TDAH)',
    text: 'Um modo para manter o foco numa coisa de cada vez: menos distrações, o tempo à vista e o próximo passo claro. É para quem quiser, e liga e desliga na hora.',
  },
} as const
