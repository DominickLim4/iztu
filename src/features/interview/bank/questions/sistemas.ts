import type { BankQuestion } from '@/features/interview/bank/format'

// Redes, web, bancos de dados e sistemas. Texto original do Iztu.

export const sistemas: readonly BankQuestion[] = [
  {
    id: 'q-sistemas-1',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Redes e web',
    prompt:
      'Um navegador pede uma página que não existe no servidor. Qual código de status HTTP a resposta deve trazer?',
    options: ['200', '301', '404', '500'],
    answer: 2,
    explanation:
      '404 quer dizer que o recurso não foi encontrado. 200 é sucesso, 301 é mudança de endereço e 500 é erro no servidor.',
  },
  {
    id: 'q-sistemas-2',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'truefalse',
    topic: 'Bancos de dados',
    prompt:
      'Criar um índice numa tabela deixa mais rápidas todas as operações nela, inclusive as que inserem linhas.',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      'O índice acelera as buscas pela coluna indexada, mas cada inserção, alteração ou remoção também precisa atualizá-lo.',
  },
  {
    id: 'q-sistemas-3',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Redes e web',
    prompt:
      'Um aplicativo precisa que os dados cheguem completos e na ordem em que foram enviados. Qual protocolo de transporte ele deve usar?',
    options: ['TCP', 'UDP', 'IP', 'DNS'],
    answer: 0,
    explanation:
      'O TCP numera, confirma e reenvia o que se perde, entregando em ordem. O UDP não garante nada disso; IP e DNS não são protocolos de transporte.',
  },
  {
    id: 'q-sistemas-4',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'truefalse',
    topic: 'Bancos de dados',
    prompt:
      'Com o isolamento SERIALIZABLE, uma transação pode ler dados que outra transação gravou mas ainda não confirmou.',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      'Ler o que não foi confirmado é a "leitura suja", que só o nível READ UNCOMMITTED permite. SERIALIZABLE é o mais restrito.',
  },
  {
    id: 'q-sistemas-5',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Sistemas',
    prompt:
      'Dois processos esperam, cada um, um recurso que o outro segura, e nenhum solta o seu. Como se chama essa situação?',
    options: [
      'Impasse (deadlock)',
      'Condição de corrida',
      'Inanição (starvation)',
      'Troca de contexto',
    ],
    answer: 0,
    explanation:
      'No impasse cada um espera o outro para sempre. Na inanição um processo nunca é atendido, mas os outros andam; na condição de corrida o resultado depende da ordem.',
  },
]
