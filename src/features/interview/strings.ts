import type { InterviewDifficulty, InterviewLang } from './engine/types'
import type { QuestionShape } from './engine/types'

// The texts of the training's screen, loaded with it (never with ./module: those are ./labels).

const plural = (count: number, one: string, many: string) =>
  `${String(count)} ${count === 1 ? one : many}`

/** The letter of an option: A, B, C… */
export const letter = (index: number) => String.fromCharCode(65 + index)

export const DIFFICULTY_TEXT: Record<InterviewDifficulty, string> = {
  easy: 'Fácil',
  medium: 'Média',
  hard: 'Difícil',
}

export const LANG_TEXT: Record<InterviewLang, string> = {
  js: 'JavaScript',
  ts: 'TypeScript',
  py: 'Python',
}

export const SHAPE_TEXT: Record<QuestionShape, string> = {
  choice: 'Múltipla escolha',
  truefalse: 'Verdadeiro ou falso',
  complexity: 'Complexidade',
  output: 'O que este código imprime',
  vault: 'Do seu cofre',
}

export const interviewStrings = {
  title: 'Treino para entrevistas',
  /** The items of its menu in the menu bar. */
  menu: { start: 'Novo treino', review: 'Rever erros' },
  /** Its group in Revisão. */
  revisitGroup: {
    label: 'Do treino para entrevistas',
    action: 'Rever no treino',
    vaultQuestion: (topic: string) => `Pergunta de ${topic}`,
  },
  /** Its number in Perfil. */
  fact: {
    label: 'Treinos para entrevistas',
    detail: (time: string, reviews: number) =>
      reviews === 0
        ? `${time} de treino`
        : `${time} de treino · ${plural(reviews, 'revisão', 'revisões')} de erros`,
  },
  lead: 'Perguntas técnicas com tempo e um desafio de código no fim, como numa entrevista.',
  retry: 'Tentar de novo',
  setup: {
    heading: 'Novo treino',
    difficulty: 'Dificuldade',
    lang: 'Linguagem',
    size: 'Perguntas',
    sizeValue: (count: number) => plural(count, 'pergunta', 'perguntas'),
    sizeHint: 'De 3 a 10, antes do desafio de código.',
    fromVault: 'Do seu cofre',
    vaultQuestions: 'Incluir as suas questões',
    vaultQuestionsHint: (count: number) =>
      count === 0
        ? 'Nenhuma questão em Questões ainda.'
        : `${plural(count, 'questão', 'questões')} em Questões; até metade do treino vem delas.`,
    vaultProblems: 'Incluir os seus problemas',
    vaultProblemsHint: (count: number) =>
      count === 0
        ? 'Nenhum problema com dificuldade e testes em Problemas.'
        : `${plural(count, 'problema', 'problemas')} com dificuldade e testes podem ser o desafio.`,
    plan: (questions: number, minutes: number) =>
      `${plural(questions, 'pergunta', 'perguntas')} e um desafio · ${String(minutes)} min`,
    start: 'Começar o treino',
    preparing: 'Preparando o treino…',
    failed: 'Não foi possível preparar o treino.',
  },
  revisit: {
    heading: 'Para rever',
    count: (count: number) =>
      count === 0
        ? 'Nenhum erro para rever.'
        : `${plural(count, 'pergunta errada', 'perguntas erradas')} na última vez.`,
    start: 'Rever erros',
    nothing: 'Nada para rever agora: as perguntas erradas voltam aqui.',
  },
  history: {
    heading: 'Histórico',
    empty: 'Os treinos feitos aparecem aqui, com acertos e tempo.',
    loading: 'Lendo o histórico…',
    failed: 'Não foi possível ler o histórico.',
    review: 'Revisão de erros',
    score: (right: number, total: number) => `${String(right)} de ${String(total)}`,
    scoreLabel: (right: number, total: number) =>
      `${String(right)} de ${String(total)} perguntas certas`,
    challenge: (passed: number, total: number) => `desafio ${String(passed)}/${String(total)}`,
    challengeLabel: (passed: number, total: number) =>
      `desafio com ${String(passed)} de ${String(total)} casos`,
    byTime: 'tempo esgotado',
  },
  run: {
    label: 'Treino em andamento',
    count: (at: number, total: number) => `${String(at)}/${String(total)}`,
    stage: (at: number, total: number) => `Etapa ${String(at)} de ${String(total)}`,
    challengeStage: 'Desafio de código',
    clock: 'Tempo restante',
    clockLabel: (spoken: string) => `Tempo restante: ${spoken}`,
    pause: 'Pausar',
    resume: 'Continuar',
    paused: 'Treino pausado',
    pausedHint: 'O relógio está parado e a pergunta fica escondida até você continuar.',
    end: 'Encerrar',
    endTitle: 'Encerrar o treino agora?',
    endText: 'O que falta conta como não respondido, e o treino vai para o histórico.',
    endConfirm: 'Encerrar o treino',
    endCancel: 'Continuar treinando',
    fiveLeft: 'Faltam 5 minutos.',
    oneLeft: 'Falta 1 minuto.',
    timeUp: 'O tempo acabou.',
    pickMany: 'Escolha todas as certas.',
    answer: 'Responder',
    next: 'Próxima',
    toChallenge: 'Ir para o desafio',
    finish: 'Ver o resultado',
    right: 'Certo.',
    wrong: 'Errado.',
    rightAnswer: (letters: string) => `A certa é ${letters}.`,
    statementIs: (truth: string) => `A resposta é ${truth}.`,
    markRight: 'certa',
    markRightChosen: 'sua resposta, certa',
    markWrongChosen: 'sua resposta, errada',
    progress: (answered: number, total: number) =>
      `${String(answered)} de ${String(total)} etapas feitas`,
    tallyRight: (count: number) => plural(count, 'certa', 'certas'),
    tallyWrong: (count: number) => plural(count, 'errada', 'erradas'),
    tallyLeft: (count: number) => `${String(count)} para fazer`,
  },
  challenge: {
    examples: 'Exemplos',
    returns: 'devolve',
    editor: (lang: string) => `Sua solução em ${lang}`,
    run: 'Executar testes',
    running: 'Executando…',
    loadingPython: 'Carregando o Python (só na primeira vez)…',
    submit: 'Entregar',
    submitHint: 'Entregar executa os testes e encerra o treino.',
    passed: (passed: number, total: number) =>
      `${String(passed)} de ${String(total)} casos passaram.`,
    allPassed: (total: number) => `Todos os ${String(total)} casos passaram.`,
    caseName: (index: number) => `Caso ${String(index)}`,
    expected: 'esperado',
    got: 'recebeu',
    error: 'erro',
    notRun: 'não executado',
    outcome: {
      'syntax-error': 'O código tem um erro de sintaxe.',
      'entry-not-found': (entry: string) => `O código não define a função ${entry}.`,
      timeout: 'O tempo de execução acabou antes de todos os casos.',
      cancelled: 'A execução foi interrompida.',
      crashed: 'Não foi possível executar o código.',
    },
    line: (line: number) => `linha ${String(line)}`,
    vault: 'Problema do seu cofre',
  },
  result: {
    done: 'Treino concluído',
    time: 'O tempo acabou',
    reviewDone: 'Revisão concluída',
    score: (right: number, total: number) => `${String(right)}/${String(total)}`,
    scoreUnit: 'perguntas certas',
    scoreLabel: (right: number, total: number) =>
      `${String(right)} de ${String(total)} perguntas certas`,
    challenge: 'Desafio',
    challengeCases: (passed: number, total: number) =>
      `${String(passed)} de ${String(total)} casos`,
    challengeNone: 'não chegou ao desafio',
    total: 'Tempo total',
    stages: 'Tempo por etapa',
    stageQuestion: (at: number) => `Pergunta ${String(at)}`,
    stageNotReached: 'não chegou',
    stateRight: 'certa',
    stateWrong: 'errada',
    stateOpen: 'sem resposta',
    solution: 'Solução de referência',
    solutionIn: (lang: string) => `Em ${lang}`,
    noSolution: 'Este problema é do seu cofre: não há solução de referência.',
    yourCode: 'Seu código',
    misses: 'Para estudar',
    missRight: (text: string) => `Certa: ${text}`,
    again: 'Novo treino',
    review: 'Rever erros',
    notSaved: 'Não foi possível guardar o treino no histórico.',
    saved: 'Treino guardado no histórico.',
  },
}
