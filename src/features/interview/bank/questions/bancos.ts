import type { BankQuestion } from '@/features/interview/bank/format'

// Bancos de dados: SQL, chaves e índices, transações e isolamento, modelagem, replicação e
// particionamento. Valem para qualquer linguagem. Texto original do Iztu.

export const bancos: readonly BankQuestion[] = [
  {
    id: 'q-bancos-1',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Bancos de dados',
    prompt: 'Que comando SQL lê linhas de uma tabela sem alterá-las?',
    options: ['UPDATE', 'SELECT', 'INSERT', 'DROP'],
    answer: 1,
    explanation:
      'SELECT consulta. UPDATE altera linhas, INSERT acrescenta e DROP apaga a tabela inteira.',
  },
  {
    id: 'q-bancos-2',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Bancos de dados',
    prompt: 'O que caracteriza a chave primária de uma tabela?',
    options: [
      'Identifica cada linha de forma única e não pode ser nula',
      'É sempre a primeira coluna criada',
      'Aponta para uma linha de outra tabela',
      'Guarda a data em que a linha foi criada',
    ],
    answer: 0,
    explanation:
      'Dois registros nunca têm a mesma chave primária, e ela sempre tem valor. Apontar para outra tabela é papel da chave estrangeira.',
  },
  {
    id: 'q-bancos-3',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'truefalse',
    topic: 'Bancos de dados',
    prompt:
      'Uma chave estrangeira impede gravar em `pedidos.cliente_id` um valor que não exista em `clientes.id`.',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'É a integridade referencial: o banco recusa a linha que apontaria para um cliente inexistente.',
  },
  {
    id: 'q-bancos-4',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Bancos de dados',
    prompt:
      'Qual cláusula de um SELECT escolhe quais linhas entram no resultado, por uma condição?',
    options: ['ORDER BY', 'GROUP BY', 'WHERE', 'LIMIT'],
    answer: 2,
    explanation:
      'WHERE filtra as linhas pela condição. ORDER BY ordena, GROUP BY agrupa e LIMIT corta a quantidade.',
  },
  {
    id: 'q-bancos-5',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Bancos de dados',
    prompt: "O que `SELECT COUNT(*) FROM alunos WHERE cidade = 'Fortaleza'` devolve?",
    options: [
      'A lista dos alunos de Fortaleza',
      'Quantas linhas de alunos têm a cidade Fortaleza',
      'Quantas colunas a tabela alunos tem',
      'Quantas cidades diferentes existem',
    ],
    answer: 1,
    explanation: '`COUNT(*)` conta as linhas que passaram pelo filtro e devolve um número só.',
  },
  {
    id: 'q-bancos-6',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'truefalse',
    topic: 'Bancos de dados',
    prompt:
      '`DELETE FROM clientes`, sem WHERE, remove a própria tabela `clientes` do banco, junto com a definição das colunas.',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      'Sem condição, o DELETE apaga todas as linhas, mas a tabela continua existindo, vazia. Quem remove a tabela é o `DROP TABLE`.',
  },
  {
    id: 'q-bancos-7',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Bancos de dados',
    prompt: 'Nas propriedades ACID de uma transação, o que quer dizer a **atomicidade**?',
    options: [
      'Cada transação roda num servidor diferente',
      'Os dados ficam gravados mesmo depois de uma queda',
      'Transações ao mesmo tempo não enxergam o meio uma da outra',
      'A transação acontece inteira ou não acontece nada dela',
    ],
    answer: 3,
    explanation:
      'Se algo falha no meio, tudo é desfeito. Sobreviver a quedas é a durabilidade; não ver o meio da outra é o isolamento.',
  },
  {
    id: 'q-bancos-8',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Bancos de dados',
    prompt: 'O que um `INNER JOIN` entre clientes e pedidos devolve?',
    options: [
      'Todos os clientes, com ou sem pedidos',
      'Todos os pedidos, com ou sem cliente',
      'Só as combinações de cliente e pedido que se correspondem pela condição do JOIN',
      'Todas as combinações possíveis de cliente com pedido',
    ],
    answer: 2,
    explanation:
      'O INNER JOIN fica só com os pares que satisfazem a condição. Manter os sem par é papel dos OUTER JOINs; todas as combinações é o CROSS JOIN.',
  },
  {
    id: 'q-bancos-9',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Bancos de dados',
    prompt:
      'Que tipo de banco guarda cada registro como um documento JSON, com campos que podem variar de um registro para outro e que o próprio banco consulta e indexa?',
    options: [
      'Banco relacional',
      'Banco de documentos',
      'Banco de grafos',
      'Banco de séries temporais',
    ],
    answer: 1,
    explanation:
      'Bancos de documentos guardam e consultam objetos com esquema flexível; os relacionais usam tabelas com colunas definidas.',
  },
  {
    id: 'q-bancos-10',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Bancos de dados',
    prompt:
      'Você quer listar **todos** os clientes, inclusive os que nunca compraram, junto com seus pedidos. Que junção usar?',
    options: [
      '`clientes INNER JOIN pedidos`',
      '`clientes RIGHT JOIN pedidos`',
      '`clientes CROSS JOIN pedidos`',
      '`clientes LEFT JOIN pedidos`',
    ],
    answer: 3,
    explanation:
      'O LEFT JOIN mantém toda linha da tabela da esquerda; quem não tem pedido aparece com as colunas de pedidos nulas.',
  },
  {
    id: 'q-bancos-11',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Bancos de dados',
    prompt:
      'Depois de `GROUP BY cidade`, você quer só as cidades com mais de 100 clientes. Que cláusula filtra os grupos?',
    options: [
      'HAVING COUNT(*) > 100',
      'WHERE COUNT(*) > 100',
      'ORDER BY COUNT(*) > 100',
      'LIMIT 100',
    ],
    answer: 0,
    explanation:
      'WHERE filtra linhas antes do agrupamento e não aceita agregações; HAVING filtra os grupos já formados.',
  },
  {
    id: 'q-bancos-12',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'truefalse',
    topic: 'Bancos de dados',
    prompt:
      'Numa tabela na terceira forma normal, uma coluna que não é chave pode depender de outra coluna que também não é chave.',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      'É exatamente o que a 3FN proíbe (dependência transitiva): esse dado deve ir para uma tabela própria.',
  },
  {
    id: 'q-bancos-13',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Bancos de dados',
    prompt:
      'Um código busca 50 pedidos numa consulta e, para cada um, faz outra consulta para buscar o cliente. Como se chama esse problema?',
    options: ['Impasse', 'Leitura fantasma', 'Consultas N+1', 'Injeção de SQL'],
    answer: 2,
    explanation:
      'São 1 + 50 idas ao banco onde uma junção, ou uma consulta com `IN`, resolveria em uma ou duas.',
  },
  {
    id: 'q-bancos-14',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Bancos de dados',
    prompt: 'Qual a defesa principal contra injeção de SQL?',
    options: [
      'Montar o SQL juntando strings com cuidado',
      'Cifrar o banco de dados em disco',
      'Usar só chaves primárias numéricas',
      'Consultas parametrizadas, com os valores enviados à parte do texto SQL',
    ],
    answer: 3,
    explanation:
      'Com parâmetros, o banco nunca interpreta o valor como parte do comando, qualquer que seja o texto digitado.',
  },
  {
    id: 'q-bancos-15',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Bancos de dados',
    prompt:
      'Há um índice B-tree comum em `(cidade, bairro)`. Qual filtro o banco consegue resolver indo direto às linhas pelo índice?',
    options: [
      "WHERE cidade = 'Recife' AND bairro = 'Boa Vista'",
      "WHERE UPPER(cidade) = 'RECIFE'",
      "WHERE cidade LIKE '%cife'",
      "WHERE bairro LIKE '%Vista'",
    ],
    answer: 0,
    explanation:
      'Igualdade nas colunas do índice, a partir da primeira, permite descer pela árvore. Uma função na coluna ou um curinga no começo do texto obrigam a examinar tudo.',
  },
  {
    id: 'q-bancos-16',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'truefalse',
    topic: 'Bancos de dados',
    prompt:
      'Com isolamento READ COMMITTED, uma transação que lê a mesma linha duas vezes pode ver valores diferentes, se outra transação confirmar uma mudança entre as leituras.',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'É a leitura não repetível: cada leitura enxerga o que já foi confirmado naquele momento. REPEATABLE READ e SERIALIZABLE impedem isso.',
  },
  {
    id: 'q-bancos-17',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Bancos de dados',
    prompt: 'O que é desnormalizar um modelo de dados?',
    options: [
      'Apagar as chaves estrangeiras para inserir mais rápido',
      'Dividir cada tabela em várias tabelas menores',
      'Repetir dados de propósito para ler mais rápido, aceitando o trabalho de manter as cópias iguais',
      'Converter todas as colunas para texto',
    ],
    answer: 2,
    explanation:
      'Guardar, por exemplo, o nome do cliente no pedido evita uma junção na leitura, mas exige atualizar os dois lugares.',
  },
  {
    id: 'q-bancos-18',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Bancos de dados',
    prompt:
      'A tabela `usuarios` tem um `id` numérico como chave primária e precisa impedir dois cadastros com o mesmo e-mail. O que usar?',
    options: [
      'Uma chave estrangeira no e-mail',
      'Um índice comum (não único) no e-mail',
      'Uma checagem no código antes de inserir, sem nada no banco',
      'Uma restrição UNIQUE na coluna de e-mail',
    ],
    answer: 3,
    explanation:
      'UNIQUE faz o próprio banco recusar o duplicado, inclusive quando dois cadastros chegam ao mesmo tempo, o que uma checagem só no código não garante.',
  },
  {
    id: 'q-bancos-19',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Bancos de dados',
    prompt: 'O que é uma **leitura fantasma**?',
    options: [
      'Uma transação repete uma consulta por intervalo e encontra linhas novas, inseridas e confirmadas por outra transação',
      'Uma transação lê dados que outra gravou e ainda não confirmou',
      'Uma linha apagada continua aparecendo para sempre',
      'O índice devolve uma linha que não existe na tabela',
    ],
    answer: 0,
    explanation:
      'Ler o que não foi confirmado é a leitura suja. A fantasma é o conjunto de linhas que muda entre duas consultas iguais; SERIALIZABLE a impede.',
  },
  {
    id: 'q-bancos-20',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Bancos de dados',
    prompt: 'Qual a ideia central do controle de concorrência por múltiplas versões (MVCC)?',
    options: [
      'Cada transação lê uma versão consistente dos dados, e quem lê não bloqueia quem escreve',
      'Cada tabela tem uma cópia por usuário conectado',
      'As escritas esperam todas as leituras abertas terminarem',
      'O banco guarda só a última versão e trava a tabela inteira a cada escrita',
    ],
    answer: 0,
    explanation:
      'Uma escrita cria uma versão nova da linha; leitores continuam vendo a versão que valia quando começaram.',
  },
  {
    id: 'q-bancos-21',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Bancos de dados',
    prompt: 'Para que serve o log de escrita antecipada (write-ahead log, WAL) de um banco?',
    options: [
      'Guardar as consultas lentas para análise',
      'Registrar quem acessou cada tabela',
      'Adiar as escritas até o banco ficar ocioso, sem garantia de gravação',
      'Gravar cada mudança no log antes de aplicá-la aos arquivos de dados, para refazer o que foi confirmado depois de uma queda',
    ],
    answer: 3,
    explanation:
      'Confirmar só exige o log gravado em disco; se o servidor cair antes de atualizar as páginas, o log é reaplicado na volta.',
  },
  {
    id: 'q-bancos-22',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'truefalse',
    topic: 'Bancos de dados',
    prompt:
      'Numa árvore B+, os registros (ou ponteiros para eles) ficam todos nas folhas, ligadas em sequência, o que torna eficientes as consultas por intervalo.',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'Os nós internos só guiam a descida; achada a primeira folha do intervalo, o resto é lido seguindo as ligações entre folhas.',
  },
  {
    id: 'q-bancos-23',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Bancos de dados',
    prompt: 'O que é particionar um banco horizontalmente entre servidores (sharding)?',
    options: [
      'Copiar o banco inteiro em vários servidores para aguentar mais leituras',
      'Dividir as linhas entre servidores por uma chave, cada servidor guardando só uma parte delas',
      'Separar as colunas de uma tabela em tabelas diferentes',
      'Mover os dados antigos para um arquivo compactado',
    ],
    answer: 1,
    explanation:
      'Cada shard tem um pedaço dos dados, por exemplo por faixa ou hash do id do cliente. Copiar tudo em vários servidores é replicação.',
  },
  {
    id: 'q-bancos-24',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Bancos de dados',
    prompt:
      'Um primário com réplica **assíncrona** confirma uma escrita e cai em seguida. Que risco há ao promover a réplica a primário?',
    options: [
      'A escrita confirmada pode não ter chegado à réplica e se perder',
      'A réplica passa a recusar leituras',
      'Os índices da réplica precisam ser recriados do zero',
      'Nenhum: a confirmação só sai depois de a réplica gravar',
    ],
    answer: 0,
    explanation:
      'Na replicação assíncrona o primário confirma sem esperar a réplica; o que estava a caminho some com a queda. A replicação síncrona evita isso, com mais latência.',
  },
  {
    id: 'q-bancos-25',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Bancos de dados',
    prompt:
      'Duas transações atualizam as contas A e B, uma na ordem A→B e a outra na ordem B→A, e de vez em quando entram em impasse. Como evitar?',
    options: [
      'Aumentar o tempo limite das transações',
      'Usar o isolamento READ UNCOMMITTED',
      'Criar um índice nas duas linhas',
      'Fazer todas as transações travarem as linhas na mesma ordem, por exemplo pelo id',
    ],
    answer: 3,
    explanation:
      'Com uma ordem global de travas, ninguém segura B esperando A enquanto outro segura A esperando B: some a espera circular.',
  },
  {
    id: 'q-bancos-26',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Bancos de dados',
    prompt:
      'A coluna `ativo` só vale verdadeiro ou falso, meio a meio. Por que um índice nela costuma ajudar pouco em `WHERE ativo = true`?',
    options: [
      'Índices não aceitam colunas booleanas',
      'O banco ignora índices em consultas com WHERE',
      'O filtro pega metade da tabela; ir do índice a cada linha sai mais caro que ler a tabela inteira em sequência',
      'O índice só ajuda em colunas de texto',
    ],
    answer: 2,
    explanation:
      'Índices compensam quando o filtro é seletivo. Com metade das linhas, o otimizador prefere a leitura sequencial.',
  },
  {
    id: 'q-bancos-27',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'truefalse',
    topic: 'Bancos de dados',
    prompt:
      '`SELECT … FOR UPDATE` trava as linhas lidas até o fim da transação, e outra transação que tente alterá-las espera.',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'É o jeito de ler um saldo e atualizá-lo sem que outra transação mude a linha no meio do caminho.',
  },
  {
    id: 'q-bancos-28',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Bancos de dados',
    prompt:
      'Uma tabela tem 10 linhas e a coluna `telefone` é nula em 3 delas. O que devolvem `COUNT(*)` e `COUNT(telefone)`?',
    options: ['10 e 7', '10 e 10', '7 e 7', '7 e 10'],
    answer: 0,
    explanation: '`COUNT(*)` conta linhas; `COUNT(coluna)` conta só os valores não nulos dela.',
  },
]
