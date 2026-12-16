// The texts of the opening's two first steps (what the person studies, then the areas kept): here
// and not in '@/app/strings', so they come with the opening's own code and never with the first
// load. The rest of the opening's texts (the balloons' step) stay in '@/app/strings'.

export const openingSteps = {
  /** The first question, once the vault is open: what the person studies. */
  field: {
    question: 'O que você estuda?',
    hint: 'Assim o app já começa com as áreas que mais vão servir para você.',
    list: 'O que você estuda',
    choices: {
      general: {
        name: 'Estudos gerais',
        says: 'Escola, faculdade, concurso ou o que você quiser aprender.',
      },
      software: {
        name: 'Desenvolvimento de software',
        says: 'Programação, entrevistas técnicas e projetos.',
      },
      medicine: {
        name: 'Medicina',
        says: 'Faculdade, residência e revisão de muito conteúdo.',
      },
    },
  },
  /** Then which areas stay in the app, marked by the answer. */
  pick: {
    question: 'Quais áreas você quer usar?',
    hint: {
      general: 'Deixamos marcadas as que servem para quase todo estudo. Mude o que quiser.',
      software: 'Deixamos todas marcadas. Desmarque as que não for usar.',
      medicine: 'Deixamos marcadas as que mais ajudam a estudar medicina. Mude o que quiser.',
    },
    always: 'Sempre no app',
    later: 'Dá para mudar depois em Configurações › Aparência › Áreas do app.',
    back: 'Voltar',
    next: 'Continuar',
  },
}
