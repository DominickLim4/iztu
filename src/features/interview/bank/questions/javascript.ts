import type { BankQuestion } from '@/features/interview/bank/format'

// JavaScript e TypeScript: a linguagem, o que um trecho imprime e o sistema de tipos. As perguntas
// de JavaScript valem para treinos em JavaScript e em TypeScript; as de tipos, só para TypeScript.
// Cada 'output' foi rodado antes de gravar a resposta, e o teste de qualidade o roda de novo.
// Texto original do Iztu.

export const javascript: readonly BankQuestion[] = [
  {
    id: 'q-javascript-1',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'output',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'js',
      text: `const preco = '10'
console.log(preco + 5, preco - 5)`,
    },
    options: ['15 5', '15 105', '105 5', '105 105'],
    answer: 2,
    explanation:
      'Com uma string, `+` concatena e dá "105"; `-` só existe para números, então "10" vira 10 e o resultado é 5.',
  },
  {
    id: 'q-javascript-2',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'output',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'js',
      text: `const cidades = ['Recife', 'Belém', 'Manaus']
console.log(cidades.indexOf('Natal'), cidades.includes('Belém'))`,
    },
    options: ['undefined true', 'null true', '3 false', '-1 true'],
    answer: 3,
    explanation:
      '`indexOf` devolve -1 quando não acha o item; `includes` devolve um booleano, e "Belém" está na lista.',
  },
  {
    id: 'q-javascript-3',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'output',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'js',
      text: `console.log(typeof null, typeof [], typeof undefined)`,
    },
    options: [
      'object object undefined',
      'null array undefined',
      'null object undefined',
      'object array object',
    ],
    answer: 0,
    explanation:
      '`typeof null` é "object" (um erro antigo mantido por compatibilidade) e arrays também são objetos; para saber se é array, usa-se `Array.isArray`.',
  },
  {
    id: 'q-javascript-4',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'output',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'O que este código imprime (uma linha por `console.log`)?',
    code: {
      lang: 'js',
      text: `const nums = [3, 1, 2]
const dobro = nums.map((n) => n * 2)
console.log(nums.join(','))
console.log(dobro.join(','))`,
    },
    options: ['6,2,4 / 6,2,4', '3,1,2 / 6,2,4', '1,2,3 / 2,4,6', '3,1,2 / 3,1,2'],
    answer: 1,
    explanation:
      '`map` devolve um array novo com cada item transformado e não mexe no original nem na ordem.',
  },
  {
    id: 'q-javascript-5',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'Que declaração cria uma variável que não pode receber outro valor depois?',
    options: ['let', 'var', 'const', 'function'],
    answer: 2,
    explanation: '`const` impede reatribuir a variável. `let` e `var` aceitam novos valores.',
  },
  {
    id: 'q-javascript-6',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'truefalse',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'Depois de `const lista = []`, a chamada `lista.push(1)` dá erro.',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      '`const` impede trocar a referência guardada na variável, não mudar o array para o qual ela aponta.',
  },
  {
    id: 'q-javascript-7',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'Qual operador compara dois valores **sem** converter o tipo de nenhum deles?',
    options: ['===', '==', '=', '=>'],
    answer: 0,
    explanation:
      '`===` só dá verdadeiro se tipo e valor forem iguais; `==` converte antes de comparar, `=` atribui e `=>` define uma função.',
  },
  {
    id: 'q-javascript-8',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'TypeScript',
    langs: ['ts'],
    prompt: 'Em TypeScript, que tipo descreve um valor que pode ser texto **ou** número?',
    options: ['string & number', 'string | number', '[string, number]', 'Array<string>'],
    answer: 1,
    explanation:
      'A barra forma uma união: o valor é de um dos tipos. `&` é interseção, e `[string, number]` é uma tupla com os dois.',
  },
  {
    id: 'q-javascript-9',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'truefalse',
    topic: 'TypeScript',
    langs: ['ts'],
    prompt:
      'Os tipos do TypeScript são conferidos na compilação e apagados do JavaScript gerado: sozinhos, eles não checam nada enquanto o programa roda.',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'O compilador tira as anotações; um dado que chega de fora (uma API, um JSON) precisa ser validado em tempo de execução.',
  },
  {
    id: 'q-javascript-10',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'output',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'js',
      text: `const idades = [10, 9, 100, 25]
idades.sort()
console.log(idades.join(' '))`,
    },
    options: ['9 10 25 100', '100 25 10 9', '10 100 25 9', '10 9 100 25'],
    answer: 2,
    explanation:
      'Sem função de comparação, `sort` compara os itens como texto: "10" < "100" < "25" < "9". Para números, usa-se `sort((a, b) => a - b)`.',
  },
  {
    id: 'q-javascript-11',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'output',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'js',
      text: `function criaContador() {
  let total = 0
  return () => ++total
}
const a = criaContador()
const b = criaContador()
a()
a()
console.log(a(), b())`,
    },
    options: ['3 3', '3 1', '2 1', '4 1'],
    answer: 1,
    explanation:
      'Cada chamada de `criaContador` cria seu próprio `total`, que a função devolvida guarda (closure): `a` chega a 3 e `b` está na primeira chamada.',
  },
  {
    id: 'q-javascript-12',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'output',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'js',
      text: `console.log(0 == '', 0 === '', null == undefined, null === undefined)`,
    },
    options: [
      'true false true false',
      'false false true false',
      'true false false false',
      'true true true false',
    ],
    answer: 0,
    explanation:
      'Com `==`, a string vazia vira 0, e `null` e `undefined` são iguais só entre si. Com `===`, tipos diferentes nunca são iguais.',
  },
  {
    id: 'q-javascript-13',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'output',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'js',
      text: `const { cidade = 'Curitiba', uf = 'PR' } = { cidade: undefined, uf: null }
console.log(\`\${cidade} \${uf}\`)`,
    },
    options: ['Curitiba PR', 'undefined null', 'undefined PR', 'Curitiba null'],
    answer: 3,
    explanation:
      'O valor padrão da desestruturação só entra quando o valor é `undefined`; `null` é um valor e fica.',
  },
  {
    id: 'q-javascript-14',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'output',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'js',
      text: `const vistos = new Set([1, '1', NaN, NaN, {}, {}])
console.log(vistos.size)`,
    },
    options: ['3', '4', '5', '6'],
    answer: 2,
    explanation:
      'O `Set` trata `NaN` como igual a si mesmo (fica um só), mas 1 e "1" são valores diferentes, e cada `{}` é um objeto distinto.',
  },
  {
    id: 'q-javascript-15',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'O que acontece com `Promise.all([p1, p2, p3])` se `p2` for rejeitada?',
    options: [
      'Ela espera todas e devolve os resultados e os erros juntos',
      'Ela é rejeitada assim que `p2` falha, com o motivo de `p2`',
      'Ela ignora `p2` e resolve com os resultados das outras',
      'Ela resolve com `undefined` no lugar do resultado de `p2`',
    ],
    answer: 1,
    explanation:
      '`Promise.all` falha na primeira rejeição. Para esperar todas e ver quais falharam, existe `Promise.allSettled`.',
  },
  {
    id: 'q-javascript-16',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'Qual destes métodos de array devolve um array novo e deixa o original como estava?',
    options: ['map', 'sort', 'splice', 'reverse'],
    answer: 0,
    explanation:
      '`map` cria outro array. `sort`, `splice` e `reverse` mudam o próprio array em que são chamados.',
  },
  {
    id: 'q-javascript-17',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'TypeScript',
    langs: ['ts'],
    prompt: 'Em TypeScript, qual a diferença entre um valor do tipo `unknown` e um do tipo `any`?',
    options: [
      '`any` obriga a conferir o tipo; `unknown` desliga a verificação',
      '`unknown` só aceita `null` e `undefined`',
      'Não há diferença: são dois nomes do mesmo tipo',
      '`unknown` obriga a conferir o tipo antes de usar o valor; `any` desliga a verificação',
    ],
    answer: 3,
    explanation:
      'Com `unknown`, chamar um método ou ler uma propriedade é erro até um `typeof` ou outra checagem estreitar o tipo; com `any`, tudo passa.',
  },
  {
    id: 'q-javascript-18',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'truefalse',
    topic: 'TypeScript',
    langs: ['ts'],
    prompt:
      'Dá para testar em tempo de execução se um objeto segue uma `interface` do TypeScript com `objeto instanceof MinhaInterface`.',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      'Interfaces só existem na compilação e somem do JavaScript; `instanceof` precisa de uma classe ou função de verdade.',
  },
  {
    id: 'q-javascript-19',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'output',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'js',
      text: `try {
  console.log(saldo)
  let saldo = 10
} catch (erro) {
  console.log(erro.name)
}`,
    },
    options: ['undefined', 'ReferenceError', '10', 'TypeError'],
    answer: 1,
    explanation:
      'Uma variável `let` existe no bloco desde o começo, mas não pode ser lida antes da declaração (zona morta temporal): a leitura lança `ReferenceError`.',
  },
  {
    id: 'q-javascript-20',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'output',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'O que este código imprime (ES2020 ou mais novo)?',
    code: {
      lang: 'js',
      text: `const pedido = { b: 1, 2: 'x', a: 2, 1: 'y' }
console.log(Object.keys(pedido).join(' '))`,
    },
    options: ['b 2 a 1', '1 2 b a', 'a b 1 2', 'b a 1 2'],
    answer: 1,
    explanation:
      'Chaves que são índices inteiros vêm primeiro, em ordem crescente; as outras vêm depois, na ordem em que foram criadas.',
  },
  {
    id: 'q-javascript-21',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'output',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'js',
      text: `let leituras = 0
const sensor = {
  get valor() {
    leituras++
    return leituras * 10
  },
}
const copia = { ...sensor }
console.log(copia.valor, copia.valor, leituras)`,
    },
    options: ['10 20 2', '20 30 3', '10 10 1', '10 20 3'],
    answer: 2,
    explanation:
      'O espalhamento lê o getter uma vez e grava o valor (10) como propriedade comum na cópia; ler a cópia não chama mais o getter.',
  },
  {
    id: 'q-javascript-22',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'output',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'O que este código imprime?',
    code: {
      lang: 'js',
      text: `const vagas = new Array(3).map(() => 'livre')
console.log(vagas.length, vagas.filter(() => true).length)`,
    },
    options: ['3 3', '0 0', '0 3', '3 0'],
    answer: 3,
    explanation:
      '`new Array(3)` cria três buracos, não três valores; `map` e `filter` pulam buracos, então o resultado do `map` também só tem buracos e o `filter` não guarda nenhum.',
  },
  {
    id: 'q-javascript-23',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'Em que ordem as letras aparecem quando este código roda?',
    code: {
      lang: 'js',
      text: `console.log('a')
setTimeout(() => console.log('b'), 0)
Promise.resolve().then(() => console.log('c'))
console.log('d')`,
    },
    options: ['a d c b', 'a b c d', 'a d b c', 'a c d b'],
    answer: 0,
    explanation:
      'O código síncrono roda primeiro (a, d); depois a fila de microtarefas (o `then`, c) e só então a tarefa do `setTimeout` (b), mesmo com atraso 0.',
  },
  {
    id: 'q-javascript-24',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt: 'O que distingue um `WeakMap` de um `Map`?',
    options: [
      'Ele guarda só números e é mais rápido',
      'As chaves são objetos guardados sem impedir que o coletor de lixo os libere',
      'Ele perde as entradas depois de um tempo fixo',
      'Ele pode ser percorrido em ordem de inserção, e o `Map` não',
    ],
    answer: 1,
    explanation:
      'Quando nada mais aponta para a chave, a entrada pode sumir; por isso o `WeakMap` não pode ser percorrido nem contado.',
  },
  {
    id: 'q-javascript-25',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'truefalse',
    topic: 'JavaScript',
    langs: ['js', 'ts'],
    prompt:
      'Uma `async function` cujo corpo faz apenas `return 5` devolve o número 5 direto para quem a chama, sem Promise.',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      'Uma `async function` sempre devolve uma Promise: o 5 vem embrulhado numa Promise resolvida, e quem chama precisa de `await` ou `then` para obtê-lo.',
  },
  {
    id: 'q-javascript-26',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'TypeScript',
    langs: ['ts'],
    prompt:
      "Com `type Forma = { tipo: 'circulo'; raio: number } | { tipo: 'quadrado'; lado: number }`, o que o TypeScript permite dentro de `if (f.tipo === 'circulo') { … }`?",
    options: [
      'Ler `f.lado`, porque as duas formas têm os mesmos campos',
      'Nada além de `f.tipo`, porque a união nunca é estreitada',
      'Ler `f.raio` só depois de um `as` explícito',
      'Ler `f.raio`, porque o tipo de `f` foi estreitado para o círculo',
    ],
    answer: 3,
    explanation:
      'O campo `tipo` é um discriminante: comparar seu valor faz o compilador saber qual membro da união está ali.',
  },
  {
    id: 'q-javascript-27',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'TypeScript',
    langs: ['ts'],
    prompt:
      'Num `switch` sobre uma união, para que serve atribuir o valor a uma variável do tipo `never` no `default`?',
    options: [
      'Para a compilação falhar se um membro novo da união ficar sem `case`',
      'Para o programa parar de rodar quando o `default` for alcançado',
      'Para liberar a memória do valor',
      'Para o TypeScript aceitar qualquer valor no `switch`',
    ],
    answer: 0,
    explanation:
      'Se todos os casos foram tratados, o valor no `default` é `never` e a atribuição compila; um caso esquecido deixa ali um tipo que não cabe em `never`.',
  },
]
