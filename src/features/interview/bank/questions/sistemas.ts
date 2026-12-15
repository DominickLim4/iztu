import type { BankQuestion } from '@/features/interview/bank/format'

// Sistemas: sistemas operacionais, concorrência e sistemas distribuídos (as cinco primeiras, de
// antes de o banco ter um arquivo por tema, incluem redes e bancos de dados e ficam aqui para não
// mudar de lugar). Valem para qualquer linguagem. Texto original do Iztu.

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
  {
    id: 'q-sistemas-6',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Sistemas operacionais',
    prompt: 'Qual a diferença essencial entre processos e threads?',
    options: [
      'Processos rodam só em um núcleo; threads, só em vários',
      'Threads de um mesmo processo compartilham a memória dele; processos diferentes têm memórias separadas',
      'Threads existem só em linguagens compiladas',
      'Processos não podem criar threads',
    ],
    answer: 1,
    explanation:
      'Threads dividem o espaço de endereços e os recursos do processo; cada processo tem o seu, protegido dos outros pelo sistema.',
  },
  {
    id: 'q-sistemas-7',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'truefalse',
    topic: 'Sistemas operacionais',
    prompt:
      'A memória virtual dá a cada processo a impressão de ter seu próprio espaço de endereços, separado dos outros.',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'O sistema traduz os endereços de cada processo para a memória física; um processo não enxerga a memória do outro.',
  },
  {
    id: 'q-sistemas-8',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Sistemas operacionais',
    prompt: 'O que é o kernel de um sistema operacional?',
    options: [
      'O programa que desenha as janelas na tela',
      'A pasta onde ficam os arquivos do usuário',
      'O primeiro aplicativo que o usuário abre',
      'A parte central que controla o hardware, a memória e os processos',
    ],
    answer: 3,
    explanation:
      'O kernel roda com privilégios totais e oferece aos programas, por chamadas de sistema, o acesso a disco, rede, memória e CPU.',
  },
  {
    id: 'q-sistemas-9',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Concorrência',
    prompt:
      'Duas threads somam 1 ao mesmo contador, sem nenhuma trava, mil vezes cada. No fim o contador às vezes vale menos de 2000. Como se chama o problema?',
    options: [
      'Condição de corrida',
      'Impasse (deadlock)',
      'Inanição (starvation)',
      'Vazamento de memória',
    ],
    answer: 0,
    explanation:
      'Ler, somar e gravar não é uma operação só: as threads se intercalam no meio e uma sobrescreve a soma da outra.',
  },
  {
    id: 'q-sistemas-10',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Concorrência',
    prompt: 'Para que serve um mutex?',
    options: [
      'Garantir que só uma thread por vez execute um trecho crítico',
      'Fazer um trecho rodar mais rápido em vários núcleos',
      'Copiar a memória de um processo para outro',
      'Medir quanto tempo uma thread levou',
    ],
    answer: 0,
    explanation:
      'Quem pega o mutex entra no trecho; as outras esperam até ele ser solto. É a forma mais simples de evitar condições de corrida.',
  },
  {
    id: 'q-sistemas-11',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'truefalse',
    topic: 'Sistemas distribuídos',
    prompt:
      'Entre serviços que conversam pela rede, uma mensagem pode atrasar, se perder ou chegar duplicada.',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'A rede não é confiável: por isso há tempos limite, novas tentativas e operações que aguentam repetição.',
  },
  {
    id: 'q-sistemas-12',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Sistemas operacionais',
    prompt: 'O que acontece numa troca de contexto?',
    options: [
      'O usuário troca de janela com o mouse',
      'O programa é recompilado para outro processador',
      'O sistema salva o estado da tarefa que estava na CPU e carrega o de outra',
      'A memória do processo é apagada',
    ],
    answer: 2,
    explanation:
      'Registradores, contador de programa e o resto do estado da tarefa são guardados para ela continuar depois de onde parou.',
  },
  {
    id: 'q-sistemas-13',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Sistemas distribuídos',
    prompt: 'O que faz um balanceador de carga na frente de vários servidores iguais?',
    options: [
      'Cifra o banco de dados',
      'Distribui os pedidos que chegam entre os servidores',
      'Compila o código dos servidores',
      'Guarda os arquivos enviados pelos usuários',
    ],
    answer: 1,
    explanation:
      'Ele reparte o tráfego e deixa de mandar pedidos para um servidor que parou de responder.',
  },
  {
    id: 'q-sistemas-14',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'truefalse',
    topic: 'Concorrência',
    prompt:
      'Várias threads que só **leem** um valor, sem que nenhuma escreva nele, precisam de um mutex para não criar condição de corrida sobre esse valor.',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      'A corrida precisa de pelo menos uma escrita: sem ela, todas as leituras veem o mesmo valor em qualquer ordem.',
  },
  {
    id: 'q-sistemas-15',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Sistemas distribuídos',
    prompt: 'Por que colocar um cache em memória na frente de um banco de dados?',
    options: [
      'Para o banco nunca mais precisar de backup',
      'Para garantir que os dados lidos estão sempre atualizados',
      'Para cifrar os dados do banco',
      'Para responder leituras repetidas sem ir ao banco toda vez',
    ],
    answer: 3,
    explanation:
      'O cache poupa o banco e a latência em leituras frequentes; o preço é poder servir um dado um pouco desatualizado.',
  },
  {
    id: 'q-sistemas-16',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Sistemas operacionais',
    prompt: 'O que é uma falta de página (page fault)?',
    options: [
      'Uma página da web que não carregou',
      'Um erro de digitação no código do kernel',
      'O processo acessou uma página que não está na memória física, e o sistema precisa providenciá-la',
      'Uma página de memória com dados corrompidos',
    ],
    answer: 2,
    explanation:
      'O hardware interrompe o acesso e o sistema traz a página do disco (ou a cria) e retoma o processo; se o endereço for inválido, o processo é encerrado.',
  },
  {
    id: 'q-sistemas-17',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Concorrência',
    prompt:
      'Um estacionamento tem 20 vagas, e cada carro é uma thread querendo entrar. Que primitiva deixa no máximo 20 dentro ao mesmo tempo?',
    options: ['Um mutex', 'Um semáforo iniciado em 20', 'Uma variável global', 'Uma thread a mais'],
    answer: 1,
    explanation:
      'Cada entrada decrementa o semáforo e cada saída incrementa; com o contador em zero, quem chega espera.',
  },
  {
    id: 'q-sistemas-18',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'truefalse',
    topic: 'Concorrência',
    prompt:
      'Uma operação atômica de comparar e trocar (compare-and-swap) permite atualizar um contador entre threads sem usar mutex.',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'A thread lê o valor, calcula o novo e só grava se o valor ainda for o lido; se outra mudou antes, tenta de novo.',
  },
  {
    id: 'q-sistemas-19',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Sistemas distribuídos',
    prompt:
      'Um app reenvia um pagamento porque a resposta do servidor não chegou. Como evitar a cobrança em dobro?',
    options: [
      'O app espera mais tempo antes de reenviar',
      'O servidor recusa qualquer pagamento repetido do mesmo valor',
      'O app nunca reenvia pedidos',
      'O app manda uma chave de idempotência, e o servidor devolve o resultado já guardado para a mesma chave',
    ],
    answer: 3,
    explanation:
      'Com a chave, o servidor reconhece a repetição e não processa de novo. Recusar pelo valor bloquearia duas compras legítimas iguais.',
  },
  {
    id: 'q-sistemas-20',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Sistemas distribuídos',
    prompt: 'O que quer dizer **consistência eventual** entre réplicas?',
    options: [
      'Toda leitura vê sempre a última escrita, em qualquer réplica',
      'As réplicas só ficam iguais se um administrador sincronizar',
      'Cada réplica guarda dados diferentes para sempre',
      'Sem novas escritas, todas as réplicas acabam com o mesmo valor, embora possam divergir por um tempo',
    ],
    answer: 3,
    explanation:
      'As atualizações se espalham com atraso; uma leitura pode ver um valor antigo, mas, parando as escritas, tudo converge.',
  },
  {
    id: 'q-sistemas-21',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Sistemas operacionais',
    prompt: 'Como funciona o escalonamento por fatias de tempo (round robin)?',
    options: [
      'Cada tarefa pronta roda por uma fatia fixa e, se não terminar, volta para o fim da fila',
      'A tarefa mais curta sempre roda primeiro, até o fim',
      'A tarefa que chegou primeiro roda até terminar',
      'Cada tarefa ganha um núcleo só para ela',
    ],
    answer: 0,
    explanation:
      'O revezamento garante que nenhuma tarefa espere demais; a fatia curta dá resposta rápida, mas aumenta as trocas de contexto.',
  },
  {
    id: 'q-sistemas-22',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Concorrência',
    prompt: 'Qual a principal vantagem de um pool de threads para atender pedidos?',
    options: [
      'Fazer cada pedido usar todos os núcleos',
      'Reaproveitar threads já criadas e limitar quantas rodam, em vez de criar uma por pedido',
      'Eliminar a necessidade de travas',
      'Garantir que os pedidos terminem na ordem em que chegaram',
    ],
    answer: 1,
    explanation:
      'Criar threads custa caro, e milhares delas disputando a CPU pioram tudo; o pool mantém um número fixo e uma fila de trabalho.',
  },
  {
    id: 'q-sistemas-23',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'truefalse',
    topic: 'Sistemas operacionais',
    prompt:
      'Quando um programa lê um arquivo, ele faz uma chamada de sistema, e o controle passa para o kernel até a leitura ser atendida.',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'Programas comuns não acessam o disco direto: pedem ao kernel, que roda em modo privilegiado e devolve o resultado.',
  },
  {
    id: 'q-sistemas-24',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Sistemas distribuídos',
    prompt:
      'O serviço de pedidos publica eventos numa fila de mensagens, e o de notas fiscais os consome no seu ritmo. Qual a vantagem principal?',
    options: [
      'Os eventos chegam sem nenhum atraso',
      'O serviço de pedidos passa a saber o resultado de cada nota na hora',
      'Os dois serviços passam a dividir o mesmo banco',
      'Se o serviço de notas cair, os eventos esperam na fila em vez de se perderem',
    ],
    answer: 3,
    explanation:
      'A fila desacopla os dois: quem publica não depende de quem consome estar no ar, e picos de pedidos são absorvidos.',
  },
  {
    id: 'q-sistemas-25',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Sistemas distribuídos',
    prompt:
      'Clientes repetem pedidos que falharam com espera exponencial. Por que somar um atraso aleatório (jitter) a essa espera?',
    options: [
      'Para os clientes não tentarem todos no mesmo instante e derrubarem o serviço de novo',
      'Para o servidor saber qual cliente tentou primeiro',
      'Para cifrar o pedido',
      'Para garantir que a segunda tentativa funcione',
    ],
    answer: 0,
    explanation:
      'Sem o sorteio, quem falhou junto volta junto; espalhar as tentativas no tempo deixa o serviço se recuperar.',
  },
  {
    id: 'q-sistemas-26',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Sistemas distribuídos',
    prompt:
      'Durante uma partição de rede, um sistema replicado continua aceitando escritas dos dois lados. Segundo o teorema CAP, do que ele abriu mão nesse período?',
    options: ['Disponibilidade', 'Consistência', 'Tolerância a partição', 'Durabilidade'],
    answer: 1,
    explanation:
      'Respondendo dos dois lados, ele fica disponível, mas os lados divergem: uma leitura pode não ver a última escrita feita do outro lado.',
  },
  {
    id: 'q-sistemas-27',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Sistemas distribuídos',
    prompt:
      'Há 5 réplicas; uma escrita espera a confirmação de W delas e uma leitura consulta R delas. Qual escolha garante que toda leitura encontra a última escrita confirmada?',
    options: ['W = 2 e R = 2', 'W = 1 e R = 3', 'W = 3 e R = 3', 'W = 2 e R = 3'],
    answer: 2,
    explanation:
      'Com R + W > 5, todo conjunto lido cruza o conjunto escrito em pelo menos uma réplica. Só 3 + 3 = 6 passa de 5.',
  },
  {
    id: 'q-sistemas-28',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Concorrência',
    prompt: 'O que é inversão de prioridade?',
    options: [
      'O escalonador passa a rodar primeiro as tarefas de prioridade baixa',
      'Duas tarefas trocam de prioridade a cada fatia de tempo',
      'Uma tarefa de prioridade baixa nunca roda porque sempre há outras mais importantes',
      'Uma tarefa de prioridade alta espera uma trava presa por uma de prioridade baixa, que não roda porque uma de prioridade média ocupa a CPU',
    ],
    answer: 3,
    explanation:
      'A média, sem relação com a trava, atrasa indiretamente a alta. A herança de prioridade resolve: quem segura a trava herda a prioridade de quem espera.',
  },
  {
    id: 'q-sistemas-29',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'truefalse',
    topic: 'Sistemas distribuídos',
    prompt:
      'Se as máquinas sincronizam o relógio por NTP, os horários de parede bastam para ordenar com segurança eventos que aconteceram em máquinas diferentes.',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      'O NTP deixa os relógios próximos, não iguais: diferenças de milissegundos e saltos de ajuste podem inverter a ordem. Relógios lógicos ordenam pela causalidade.',
  },
  {
    id: 'q-sistemas-30',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Sistemas distribuídos',
    prompt: 'O que um relógio lógico de Lamport garante?',
    options: [
      'Se o contador de a é menor que o de b, então a causou b',
      'Os contadores de todas as máquinas são sempre iguais',
      'Se o evento a causou o evento b, o contador de a é menor que o de b',
      'O contador de cada evento é o horário real em milissegundos',
    ],
    answer: 2,
    explanation:
      'A garantia vale num sentido só: contadores em ordem não provam causa, porque eventos independentes também podem ter contadores em ordem.',
  },
  {
    id: 'q-sistemas-31',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Sistemas operacionais',
    prompt: 'O que é thrashing?',
    options: [
      'Um processo que apaga os arquivos de outro',
      'O sistema passa quase todo o tempo trocando páginas entre a memória e o disco e quase não avança no trabalho',
      'A CPU desligando núcleos para economizar energia',
      'Várias threads esperando a mesma trava',
    ],
    answer: 1,
    explanation:
      'Quando os processos ativos precisam de mais memória do que existe, cada um tira as páginas do outro, e as faltas de página dominam o tempo.',
  },
  {
    id: 'q-sistemas-32',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Concorrência',
    prompt:
      'Sem sincronização, o compilador e a CPU podem reordenar leituras e escritas, e uma thread pode ver as escritas de outra fora de ordem. O que impõe a ordem entre threads?',
    options: [
      'Barreiras de memória, que travas e operações atômicas já incluem',
      'Declarar as variáveis como globais',
      'Rodar com mais threads',
      'Imprimir os valores enquanto depura',
    ],
    answer: 0,
    explanation:
      'Soltar uma trava publica as escritas feitas antes dela, e quem pega a mesma trava depois as enxerga; sem isso o modelo de memória não promete nada.',
  },
  {
    id: 'q-sistemas-33',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Sistemas distribuídos',
    prompt:
      'Um pedido passa por estoque, pagamento e entrega, cada serviço com seu banco. Sem transação distribuída, como desfazer a reserva de estoque quando o pagamento falha?',
    options: [
      'Com um ROLLBACK no banco do serviço de pagamento',
      'Esperando o estoque expirar sozinho',
      'Repetindo o pagamento até ele funcionar',
      'Com uma saga: cada passo tem uma ação de compensação, executada para desfazer o que já foi feito',
    ],
    answer: 3,
    explanation:
      'Cada serviço confirma localmente; se um passo falha, as compensações dos anteriores (liberar o estoque, estornar) rodam em ordem inversa.',
  },
  {
    id: 'q-sistemas-34',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Sistemas distribuídos',
    prompt:
      'Uma fila entrega cada mensagem **pelo menos uma vez**. O que o consumidor precisa ser para que o efeito final seja o de uma entrega só?',
    options: [
      'Mais rápido que o produtor',
      'Único: só um consumidor pode ler a fila',
      'Idempotente: processar a mesma mensagem de novo não muda o resultado',
      'Síncrono: responde antes de processar',
    ],
    answer: 2,
    explanation:
      'Repetições acontecem quando a confirmação se perde; se reprocessar não tem efeito extra (por exemplo, registrando o id da mensagem), a duplicata não faz mal.',
  },
]
