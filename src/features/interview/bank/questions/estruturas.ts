import type { BankQuestion } from '@/features/interview/bank/format'

// Estruturas de dados, algoritmos e grafos: escolha, certo ou errado e uma de complexidade. Valem
// para qualquer linguagem. Texto original do Iztu.

export const estruturas: readonly BankQuestion[] = [
  {
    id: 'q-estruturas-1',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Estruturas de dados',
    prompt:
      'Você empilha pratos para lavar e sempre pega o de cima. Que estrutura funciona desse jeito, devolvendo primeiro o último que entrou?',
    options: ['Fila', 'Pilha', 'Árvore binária de busca', 'Tabela de hash'],
    answer: 1,
    explanation:
      'A pilha devolve primeiro o último elemento colocado (LIFO). A fila devolve primeiro o mais antigo.',
  },
  {
    id: 'q-estruturas-2',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'truefalse',
    topic: 'Estruturas de dados',
    prompt:
      'Num mapa de hash com uma boa função de espalhamento, achar o valor de uma chave leva, em média, tempo constante.',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'A chave vira um índice pela função de hash; com poucas colisões, a busca não depende do número de chaves.',
  },
  {
    id: 'q-estruturas-3',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Algoritmos',
    prompt:
      'Uma lista **ordenada** tem 1.000 números. Usando busca binária, quantas comparações bastam, no pior caso, para saber se um valor está nela?',
    options: ['Cerca de 10', 'Cerca de 100', 'Cerca de 500', 'Cerca de 1.000'],
    answer: 0,
    explanation: 'Cada comparação corta a lista pela metade: 2¹⁰ = 1.024 já cobre 1.000 elementos.',
  },
  {
    id: 'q-estruturas-4',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Estruturas de dados',
    prompt:
      'Um sistema recebe tarefas o tempo todo e precisa sempre tirar a de menor prazo, com inserir e retirar em O(log n). Qual estrutura atende?',
    options: ['Heap binário', 'Pilha', 'Fila simples', 'Tabela de hash'],
    answer: 0,
    explanation:
      'Um heap mínimo mantém o menor no topo: inserir e retirar o menor custam O(log n). As outras não sabem qual é o menor sem percorrer tudo.',
  },
  {
    id: 'q-estruturas-5',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'truefalse',
    topic: 'Estruturas de dados',
    prompt:
      'Inserir n chaves numa tabela de hash que dobra de tamanho quando enche custa O(n) no total, em média.',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'Cada redimensionamento copia tudo, mas eles ficam cada vez mais raros: somados, custam O(n), e cada inserção sai O(1) amortizado.',
  },
  {
    id: 'q-estruturas-6',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Grafos',
    prompt:
      'Um grafo dirigido tem arestas com peso negativo, mas nenhum ciclo de peso negativo. Qual algoritmo acha os menores caminhos a partir de um vértice?',
    options: ['Bellman-Ford', 'Dijkstra', 'Busca em largura', 'Prim'],
    answer: 0,
    explanation:
      'Bellman-Ford relaxa todas as arestas n − 1 vezes e aceita pesos negativos. Dijkstra pode errar com eles; busca em largura ignora pesos; Prim monta árvore geradora, não caminhos.',
  },
  {
    id: 'q-estruturas-7',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'truefalse',
    topic: 'Estruturas de dados',
    prompt: 'Num heap binário, achar um valor qualquer (não o do topo) custa O(log n).',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      'O heap só ordena pai e filhos; um valor qualquer pode estar em qualquer ramo, e a busca custa O(n).',
  },
  {
    id: 'q-estruturas-8',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Estruturas de dados',
    prompt:
      'Numa agência dos Correios, quem chega primeiro é atendido primeiro. Que estrutura guarda a vez de cada pessoa desse jeito?',
    options: ['Pilha', 'Fila', 'Conjunto (set)', 'Árvore binária de busca'],
    answer: 1,
    explanation:
      'A fila devolve primeiro o elemento mais antigo (FIFO), como a ordem de chegada. A pilha devolveria o último a chegar.',
  },
  {
    id: 'q-estruturas-9',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'truefalse',
    topic: 'Estruturas de dados',
    prompt:
      'Num array guardado em memória contígua, ler o elemento de índice i custa O(i), porque é preciso passar pelos anteriores.',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      'O endereço do elemento sai de uma conta (início + índice × tamanho do item), sem percorrer os anteriores: a leitura custa O(1).',
  },
  {
    id: 'q-estruturas-10',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Estruturas de dados',
    prompt:
      'Numa lista ligada simples, com ponteiro só para o primeiro nó, qual destas operações custa O(1)?',
    options: [
      'Ler o 500º elemento',
      'Inserir um nó no fim',
      'Achar o maior valor',
      'Inserir um nó no início',
    ],
    answer: 3,
    explanation:
      'Basta apontar o nó novo para o antigo primeiro e trocar o ponteiro de início. As outras precisam andar pela lista.',
  },
  {
    id: 'q-estruturas-11',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Estruturas de dados',
    prompt:
      'Um cadastro precisa responder, milhões de vezes por dia, se um CPF já foi registrado. A ordem dos CPFs não importa. Qual estrutura serve melhor?',
    options: ['Conjunto baseado em hash', 'Lista ligada', 'Pilha', 'Fila'],
    answer: 0,
    explanation:
      'O conjunto de hash responde se um valor está nele em tempo constante, em média. Lista, pilha e fila precisariam percorrer os itens.',
  },
  {
    id: 'q-estruturas-12',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'truefalse',
    topic: 'Algoritmos',
    prompt:
      'A busca binária funciona numa lista **desordenada**, desde que se comece pelo elemento do meio.',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      'A busca binária descarta metade da lista a cada passo porque sabe que os menores estão de um lado; sem ordem, essa conclusão não vale.',
  },
  {
    id: 'q-estruturas-13',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Grafos',
    prompt:
      'Numa rede de amizades (sem pesos nas ligações), você quer o menor número de passos entre duas pessoas. Qual algoritmo resolve diretamente?',
    options: [
      'Busca em profundidade (DFS)',
      'Ordenação topológica',
      'Busca em largura (BFS)',
      'Algoritmo de Kruskal',
    ],
    answer: 2,
    explanation:
      'A BFS visita os vértices por camadas de distância; a primeira vez que alcança o destino é pelo menor número de arestas.',
  },
  {
    id: 'q-estruturas-14',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Estruturas de dados',
    prompt:
      'Percorrendo uma árvore binária de busca **em ordem** (esquerda, nó, direita), em que ordem os valores aparecem?',
    options: ['Decrescente', 'Por nível, de cima para baixo', 'Na ordem de inserção', 'Crescente'],
    answer: 3,
    explanation:
      'Na árvore de busca, tudo à esquerda é menor que o nó e tudo à direita é maior; visitar esquerda, nó e direita lista os valores do menor ao maior.',
  },
  {
    id: 'q-estruturas-15',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Estruturas de dados',
    prompt:
      'Um cache que descarta o item usado há mais tempo (LRU) precisa de `get` e `put` em O(1). Que combinação de estruturas atende?',
    options: [
      'Mapa de hash e lista duplamente ligada',
      'Um array ordenado pelo último uso',
      'Um heap mínimo pelo horário de uso',
      'Uma árvore binária de busca pela chave',
    ],
    answer: 0,
    explanation:
      'O mapa acha o nó da chave em O(1); a lista duplamente ligada move esse nó para a frente e tira o do fim em O(1). As outras opções custam O(log n) ou O(n).',
  },
  {
    id: 'q-estruturas-16',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'truefalse',
    topic: 'Estruturas de dados',
    prompt:
      'Uma árvore binária de busca **sem** balanceamento que recebe as chaves já em ordem crescente passa a se comportar como uma lista, com busca em O(n).',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'Cada chave nova é maior que todas e vai sempre para a direita: a árvore vira uma corrente de altura n.',
  },
  {
    id: 'q-estruturas-17',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Grafos',
    prompt:
      'As disciplinas de um curso têm pré-requisitos, sem ciclos entre elas. Que algoritmo produz uma ordem para cursá-las em que cada uma vem depois dos seus pré-requisitos?',
    options: ['Dijkstra', 'Árvore geradora mínima', 'Ordenação topológica', 'Busca binária'],
    answer: 2,
    explanation:
      'A ordenação topológica lista os vértices de um grafo dirigido acíclico de modo que toda aresta vá de um vértice anterior para um posterior.',
  },
  {
    id: 'q-estruturas-18',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Algoritmos',
    prompt:
      'Qual destes algoritmos de ordenação é **estável** e garante O(n log n) também no pior caso?',
    options: ['Quicksort', 'Heapsort', 'Selection sort', 'Merge sort'],
    answer: 3,
    explanation:
      'O merge sort sempre divide ao meio e, ao intercalar, mantém a ordem dos iguais. Heapsort não é estável, quicksort pode cair em O(n²) e selection sort é O(n²).',
  },
  {
    id: 'q-estruturas-19',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Estruturas de dados',
    prompt:
      'Um algoritmo precisa inserir e retirar elementos tanto no começo quanto no fim, sempre em O(1). Qual estrutura foi feita para isso?',
    options: ['Deque (fila de duas pontas)', 'Pilha', 'Heap binário', 'Trie'],
    answer: 0,
    explanation:
      'O deque permite inserir e retirar nas duas pontas em tempo constante; a pilha só mexe numa ponta e o heap só tira o topo.',
  },
  {
    id: 'q-estruturas-20',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Algoritmos',
    prompt:
      'Num array **ordenado**, você quer achar dois números que somem um alvo, em O(n) e sem memória extra. Que técnica serve?',
    options: [
      'Dois ponteiros, um em cada ponta, que se aproximam conforme a soma',
      'Testar todos os pares possíveis',
      'Uma pilha com os números já vistos',
      'Ordenar o array de novo a cada passo',
    ],
    answer: 0,
    explanation:
      'Se a soma passa do alvo, o ponteiro da direita recua; se falta, o da esquerda avança. Cada passo descarta um elemento: no máximo n passos.',
  },
  {
    id: 'q-estruturas-21',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'truefalse',
    topic: 'Grafos',
    prompt:
      'Uma busca em profundidade num grafo guardado em listas de adjacência, com V vértices e E arestas, custa O(V · E).',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      'Cada vértice é visitado uma vez e cada lista de adjacência é percorrida uma vez: o custo é a soma, O(V + E), não o produto.',
  },
  {
    id: 'q-estruturas-22',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Estruturas de dados',
    prompt:
      'Cabos vão sendo ligados entre computadores, um de cada vez, e a cada momento é preciso saber se dois computadores já estão na mesma rede. Que estrutura faz isso de forma quase constante por operação?',
    options: ['Pilha', 'Fila de prioridade', 'União e busca (conjuntos disjuntos)', 'Trie'],
    answer: 2,
    explanation:
      'Cada rede é um conjunto: ligar um cabo une dois conjuntos e perguntar compara os representantes. Com compressão de caminho e união por tamanho, cada operação é quase O(1).',
  },
  {
    id: 'q-estruturas-23',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Grafos',
    prompt: 'Por que o algoritmo de Dijkstra pode errar quando há arestas de peso negativo?',
    options: [
      'A fila de prioridade não aceita números negativos',
      'Ele dá a distância de um vértice por definitiva ao tirá-lo da fila, e uma aresta negativa achada depois poderia baratear esse caminho',
      'Ele só funciona em grafos não dirigidos',
      'Arestas negativas sempre formam um ciclo',
    ],
    answer: 1,
    explanation:
      'Dijkstra supõe que nenhum caminho fica mais barato ao ganhar arestas; com pesos negativos essa suposição cai, e uma distância já fechada pode estar errada.',
  },
  {
    id: 'q-estruturas-24',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Estruturas de dados',
    prompt:
      'Numa árvore AVL, qual é a maior diferença permitida entre as alturas das subárvores esquerda e direita de qualquer nó?',
    options: ['0', '1', '2', 'log n'],
    answer: 1,
    explanation:
      'A AVL rebalanceia com rotações sempre que a diferença chega a 2; assim a altura fica em O(log n).',
  },
  {
    id: 'q-estruturas-25',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'truefalse',
    topic: 'Algoritmos',
    prompt:
      'Com moedas de 1, 3 e 4, a estratégia gulosa (pegar sempre a maior moeda que cabe) dá o menor número de moedas para um troco de 6.',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      'A gulosa faz 4 + 1 + 1, três moedas; o ótimo é 3 + 3, duas. Para esse conjunto de moedas a gulosa não serve, e a programação dinâmica acha o ótimo.',
  },
  {
    id: 'q-estruturas-26',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Grafos',
    prompt:
      'Numa busca em profundidade sobre um grafo **dirigido**, que sinal mostra que o grafo tem um ciclo?',
    options: [
      'Uma aresta para qualquer vértice já visitado',
      'Haver mais arestas do que vértices',
      'Uma aresta para um vértice que ainda está na pilha da recursão',
      'Algum vértice sem arestas de entrada',
    ],
    answer: 2,
    explanation:
      'Uma aresta para um ancestral ainda aberto fecha um caminho de volta: é um ciclo. Num grafo dirigido, chegar a um vértice já terminado (aresta cruzada) não forma ciclo.',
  },
  {
    id: 'q-estruturas-27',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'complexity',
    topic: 'Estruturas de dados',
    prompt:
      'Qual o custo de montar um heap binário a partir de n elementos dados de uma vez, ajustando os nós de baixo para cima (heapify)?',
    options: ['O(log n)', 'O(n)', 'O(n log n)', 'O(n²)'],
    answer: 1,
    explanation:
      'A maioria dos nós está perto das folhas e desce pouco; somando o trabalho de cada nível, o total fica proporcional a n.',
  },
  {
    id: 'q-estruturas-28',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Estruturas de dados',
    prompt:
      'Que estrutura pode responder "talvez esteja" para um item que nunca entrou, mas nunca responde "não está" para um item que entrou, usando bem menos memória que guardar os itens?',
    options: ['Filtro de Bloom', 'Tabela de hash com encadeamento', 'Trie', 'Árvore B'],
    answer: 0,
    explanation:
      'O filtro de Bloom marca bits com várias funções de hash: um item inserido sempre acha seus bits ligados, mas outros itens podem achar os mesmos bits por acaso.',
  },
  {
    id: 'q-estruturas-29',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'truefalse',
    topic: 'Algoritmos',
    prompt:
      'O quicksort com pivô sorteado ao acaso tem custo **esperado** O(n log n) para qualquer entrada de elementos distintos, mesmo uma já ordenada.',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'Com o sorteio, o custo depende das escolhas aleatórias e não da ordem da entrada; a média sobre essas escolhas é O(n log n).',
  },
  {
    id: 'q-estruturas-30',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Grafos',
    prompt:
      'Num grafo em que toda aresta pesa 0 ou 1, como achar os menores caminhos a partir de um vértice em O(V + E)?',
    options: [
      'Busca em profundidade comum',
      'Busca em largura com deque: vizinho por aresta 0 entra na frente, por aresta 1 entra no fim',
      'Floyd-Warshall',
      'Ordenação topológica',
    ],
    answer: 1,
    explanation:
      'O deque mantém os vértices em ordem de distância sem precisar de heap; cada vértice e aresta é tratado um número constante de vezes.',
  },
]
