import type { BankQuestion } from '@/features/interview/bank/format'

// Python 3: a linguagem e o que um trecho imprime, só para treinos em Python. Cada 'output' foi
// rodado antes de gravar a resposta, e o teste de navegador o roda de novo no executor do app.
// Texto original do Iztu.

export const python: readonly BankQuestion[] = [
  {
    id: 'q-python-1',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'output',
    topic: 'Python',
    langs: ['py'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'py',
      text: `palavra = "maracujá"
print(palavra[1:4], palavra[-1])`,
    },
    options: ['mar á', 'arac á', 'ara j', 'ara á'],
    answer: 3,
    explanation:
      'A fatia `[1:4]` pega os índices 1, 2 e 3 (o 4 fica de fora); o índice -1 é o último caractere.',
  },
  {
    id: 'q-python-2',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'output',
    topic: 'Python',
    langs: ['py'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'py',
      text: `print(17 // 5, 17 % 5, 17 / 5)`,
    },
    options: ['3.4 2 3', '3 2 3', '3 2 3.4', '4 2 3.4'],
    answer: 2,
    explanation:
      '`//` é a divisão inteira (3), `%` é o resto (2) e `/` é sempre a divisão com casas decimais (3.4).',
  },
  {
    id: 'q-python-3',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'output',
    topic: 'Python',
    langs: ['py'],
    prompt: 'O que este código imprime (uma linha por `print`)?',
    code: {
      lang: 'py',
      text: `estoque = {"arroz": 3, "feijão": 0}
print(estoque.get("café", 5))
print(estoque.get("feijão", 5))`,
    },
    options: ['5 / 5', '5 / 0', 'None / 0', '0 / 0'],
    answer: 1,
    explanation:
      '`get` devolve o padrão só quando a chave não existe; "feijão" existe e vale 0, mesmo que 0 pareça "vazio".',
  },
  {
    id: 'q-python-4',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'output',
    topic: 'Python',
    langs: ['py'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'py',
      text: `siglas = ["sp", "rj", "mg"]
print("-".join(siglas).upper())`,
    },
    options: ['SP-RJ-MG', 'SP-RJ-MG-', "['SP', 'RJ', 'MG']", 'SP RJ MG'],
    answer: 0,
    explanation:
      '`join` une os itens com o separador "-" numa só string, e `upper` passa tudo para maiúsculas.',
  },
  {
    id: 'q-python-5',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Python',
    langs: ['py'],
    prompt: 'Qual destes tipos do Python é **imutável**?',
    options: ['Lista', 'Dicionário', 'Conjunto (set)', 'Tupla'],
    answer: 3,
    explanation:
      'Depois de criada, a tupla não ganha, perde nem troca itens. Lista, dicionário e set podem mudar.',
  },
  {
    id: 'q-python-6',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'truefalse',
    topic: 'Python',
    langs: ['py'],
    prompt:
      'Em Python, a indentação faz parte da sintaxe: é ela que diz quais linhas estão dentro de um bloco.',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'Não há chaves para os blocos; o corpo de um `if`, `for` ou `def` é o conjunto de linhas indentadas abaixo dele.',
  },
  {
    id: 'q-python-7',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Python',
    langs: ['py'],
    prompt: 'Como se testa se a chave `"cpf"` existe no dicionário `cliente`?',
    options: [
      'cliente.has("cpf")',
      '"cpf" in cliente',
      'cliente.contains("cpf")',
      'cliente.exists("cpf")',
    ],
    answer: 1,
    explanation:
      'O operador `in` num dicionário procura entre as chaves. Os outros métodos não existem no `dict`.',
  },
  {
    id: 'q-python-8',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Python',
    langs: ['py'],
    prompt: 'Que números `range(2, 8, 2)` produz?',
    options: ['2, 4, 6', '2, 4, 6, 8', '2, 3, 4, 5, 6, 7', '4, 6, 8'],
    answer: 0,
    explanation: 'Começa em 2, anda de 2 em 2 e para **antes** de 8.',
  },
  {
    id: 'q-python-9',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'truefalse',
    topic: 'Python',
    langs: ['py'],
    prompt: 'Em Python 3, `print` é uma função e se chama com parênteses: `print("oi")`.',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'No Python 2, `print` era um comando; no Python 3 virou função, e `print "oi"` é erro de sintaxe.',
  },
  {
    id: 'q-python-10',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'output',
    topic: 'Python',
    langs: ['py'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'py',
      text: `nomes = ["bruno", "Ana", "caio", "Davi"]
print(sorted(nomes))`,
    },
    options: [
      "['Ana', 'bruno', 'caio', 'Davi']",
      "['Ana', 'Davi', 'bruno', 'caio']",
      "['bruno', 'caio', 'Ana', 'Davi']",
      "['Davi', 'caio', 'bruno', 'Ana']",
    ],
    answer: 1,
    explanation:
      'Strings são comparadas pelo código de cada caractere, e as maiúsculas vêm antes das minúsculas. Para ignorar isso, `sorted(nomes, key=str.lower)`.',
  },
  {
    id: 'q-python-11',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'output',
    topic: 'Python',
    langs: ['py'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'py',
      text: `print([n * n for n in range(6) if n % 2])`,
    },
    options: ['[0, 4, 16]', '[1, 4, 9, 16, 25]', '[1, 9, 25]', '[0, 1, 9, 25]'],
    answer: 2,
    explanation:
      '`n % 2` é 1 (verdadeiro) só para os ímpares 1, 3 e 5; a compreensão guarda o quadrado de cada um.',
  },
  {
    id: 'q-python-12',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'output',
    topic: 'Python',
    langs: ['py'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'py',
      text: `siglas = ["BA", "PE", "CE"]
capitais = ["Salvador", "Recife"]
print(dict(zip(siglas, capitais)))`,
    },
    options: [
      "{'BA': 'Salvador', 'PE': 'Recife', 'CE': None}",
      "[('BA', 'Salvador'), ('PE', 'Recife')]",
      'ValueError',
      "{'BA': 'Salvador', 'PE': 'Recife'}",
    ],
    answer: 3,
    explanation:
      '`zip` para na lista mais curta, sem erro: "CE" fica sem par e não entra no dicionário.',
  },
  {
    id: 'q-python-13',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'output',
    topic: 'Python',
    langs: ['py'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'py',
      text: `texto = "a-b--c"
print(texto.split("-"))`,
    },
    options: ["['a', 'b', '', 'c']", "['a', 'b', 'c']", "['a', 'b', '-', 'c']", "['a-b--c']"],
    answer: 0,
    explanation:
      'Com um separador dado, cada ocorrência corta a string; entre os dois hífens seguidos sobra uma string vazia.',
  },
  {
    id: 'q-python-14',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Python',
    langs: ['py'],
    prompt: 'Qual a diferença entre `[x * 2 for x in dados]` e `(x * 2 for x in dados)`?',
    options: [
      'O primeiro cria uma tupla; o segundo, uma lista',
      'O primeiro monta a lista inteira na memória; o segundo cria um gerador que produz um valor por vez',
      'Nenhuma: os parênteses são só estilo',
      'O segundo é um erro de sintaxe',
    ],
    answer: 1,
    explanation:
      'Com parênteses, a expressão é um gerador: calcula cada item quando pedido e só pode ser percorrida uma vez.',
  },
  {
    id: 'q-python-15',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Python',
    langs: ['py'],
    prompt: 'O que `with open("notas.txt") as arquivo:` garante?',
    options: [
      'Que o arquivo é criado se não existir',
      'Que o arquivo é lido inteiro para a memória',
      'Que o arquivo é fechado ao sair do bloco, mesmo se uma exceção acontecer',
      'Que nenhum outro programa consegue abrir o arquivo',
    ],
    answer: 2,
    explanation:
      'O `with` chama a saída do gerenciador de contexto em qualquer caso, e a do arquivo o fecha.',
  },
  {
    id: 'q-python-16',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'truefalse',
    topic: 'Python',
    langs: ['py'],
    prompt:
      'A partir do Python 3.7, um dicionário mantém as chaves na ordem em que foram inseridas.',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'Desde a 3.7, a ordem de inserção é garantida pela linguagem; percorrer o dicionário segue essa ordem.',
  },
  {
    id: 'q-python-17',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Python',
    langs: ['py'],
    prompt: 'Numa função `def registra(*args, **kwargs)`, o que chega em `args` e em `kwargs`?',
    options: [
      '`args` recebe os argumentos posicionais como tupla; `kwargs`, os nomeados como dicionário',
      '`args` recebe os nomeados como lista; `kwargs`, os posicionais como tupla',
      'Os dois recebem a mesma lista de argumentos',
      '`args` recebe só o primeiro argumento; `kwargs`, o resto',
    ],
    answer: 0,
    explanation:
      'Um asterisco junta os posicionais restantes numa tupla; dois juntam os passados por nome num dicionário.',
  },
  {
    id: 'q-python-18',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Python',
    langs: ['py'],
    prompt: 'Qual destes valores pode ser usado como chave de um dicionário?',
    options: ['[-8.05, -34.9]', '(-8.05, -34.9)', '{"lat": -8.05}', '{-8.05, -34.9}'],
    answer: 1,
    explanation:
      'Chaves precisam ser hashable: a tupla de números é; lista, dicionário e set são mutáveis e não são.',
  },
  {
    id: 'q-python-19',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'output',
    topic: 'Python',
    langs: ['py'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'py',
      text: `funcoes = [lambda: i * 10 for i in range(3)]
print([f() for f in funcoes])`,
    },
    options: ['[0, 10, 20]', '[30, 30, 30]', '[20, 20, 20]', '[0, 0, 0]'],
    answer: 2,
    explanation:
      'As lambdas leem `i` quando são chamadas, não quando são criadas; nessa hora o laço acabou e `i` vale 2. Para fixar o valor: `lambda i=i: i * 10`.',
  },
  {
    id: 'q-python-20',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'output',
    topic: 'Python',
    langs: ['py'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'py',
      text: `a = [1, 2]
b = a
b += [3]
a = a + [4]
print(a, b)`,
    },
    options: [
      '[1, 2, 3, 4] [1, 2, 3, 4]',
      '[1, 2, 4] [1, 2, 3]',
      '[1, 2, 3, 4] [1, 2, 3]',
      '[1, 2, 3] [1, 2, 3, 4]',
    ],
    answer: 2,
    explanation:
      '`b += [3]` estende a mesma lista que `a` aponta; já `a + [4]` cria uma lista nova e só `a` passa a apontar para ela.',
  },
  {
    id: 'q-python-21',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'output',
    topic: 'Python',
    langs: ['py'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'py',
      text: `pares = (n for n in range(10) if n % 2 == 0)
print(sum(pares), sum(pares))`,
    },
    options: ['20 20', '20 0', '0 0', '20 None'],
    answer: 1,
    explanation:
      'O gerador produz 0, 2, 4, 6 e 8 (soma 20) e se esgota; a segunda soma não recebe nenhum valor e dá 0.',
  },
  {
    id: 'q-python-22',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'output',
    topic: 'Python',
    langs: ['py'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'py',
      text: `def status():
    try:
        return "ok"
    finally:
        print("fim", end=" ")

print(status())`,
    },
    options: ['fim ok', 'ok fim', 'ok', 'fim'],
    answer: 0,
    explanation:
      'O `finally` roda antes de a função de fato devolver o valor; só depois o `print` de fora recebe "ok" e o imprime.',
  },
  {
    id: 'q-python-23',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'output',
    topic: 'Python',
    langs: ['py'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'py',
      text: `class Turma:
    alunos = []

    def entra(self, nome):
        self.alunos.append(nome)

a, b = Turma(), Turma()
a.entra("Lia")
b.entra("Rui")
print(len(a.alunos), len(Turma.alunos))`,
    },
    options: ['1 1', '1 2', '2 1', '2 2'],
    answer: 3,
    explanation:
      '`alunos` é atributo da classe, criado uma vez e compartilhado; `self.alunos.append` muda essa mesma lista. Uma lista por objeto se cria no `__init__`.',
  },
  {
    id: 'q-python-24',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Python',
    langs: ['py'],
    prompt:
      'No CPython padrão (com o GIL), quatro threads fazem só cálculo pesado em Python puro. O que acontece?',
    options: [
      'As quatro rodam em paralelo, uma em cada núcleo',
      'O programa dá erro ao criar a segunda thread',
      'Só uma thread roda bytecode Python por vez; para usar vários núcleos, usa-se `multiprocessing`',
      'As threads rodam em sequência: a segunda só começa quando a primeira termina',
    ],
    answer: 2,
    explanation:
      'O GIL deixa uma thread por vez executar bytecode, alternando entre elas; processos separados têm cada um seu interpretador e seu GIL.',
  },
  {
    id: 'q-python-25',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Python',
    langs: ['py'],
    prompt: 'O que o decorador `@functools.cache` (Python 3.9 ou mais novo) faz numa função?',
    options: [
      'Grava o resultado em disco para a próxima execução do programa',
      'Guarda o resultado de cada combinação de argumentos e devolve o guardado nas chamadas repetidas',
      'Faz a função rodar numa thread separada',
      'Impede que a função seja chamada mais de uma vez',
    ],
    answer: 1,
    explanation:
      'É memoização em memória, pelo tempo de vida do processo; os argumentos precisam ser hashable para servirem de chave.',
  },
  {
    id: 'q-python-26',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'truefalse',
    topic: 'Python',
    langs: ['py'],
    prompt: 'Para duas listas `a` e `b`, `a is b` e `a == b` sempre dão o mesmo resultado.',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      '`==` compara o conteúdo; `is` pergunta se são o mesmo objeto. `[1] == [1]` é verdadeiro, mas `[1] is [1]` é falso.',
  },
  {
    id: 'q-python-27',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Python',
    langs: ['py'],
    prompt:
      'Uma classe define `__eq__` e não define `__hash__`. O que acontece ao usar um objeto dela como chave de dicionário?',
    options: [
      'Funciona, usando a identidade do objeto como hash',
      'Funciona, usando `__eq__` para calcular o hash',
      'Funciona, mas o dicionário aceita só uma chave dessa classe',
      'Dá `TypeError`: o objeto deixou de ser hashable',
    ],
    answer: 3,
    explanation:
      'Definir `__eq__` sem `__hash__` faz o Python pôr `__hash__ = None` na classe, para que objetos iguais não acabem com hashes diferentes.',
  },
]
