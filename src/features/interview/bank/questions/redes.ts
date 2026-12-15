import type { BankQuestion } from '@/features/interview/bank/format'

// Redes e web: HTTP, DNS, TCP e UDP, TLS, cookies, CORS, cache e segurança no navegador. Valem
// para qualquer linguagem. Texto original do Iztu.

export const redes: readonly BankQuestion[] = [
  {
    id: 'q-redes-1',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Redes e web',
    prompt: 'O que o DNS faz quando você digita `loja.exemplo.com.br` no navegador?',
    options: [
      'Descobre o endereço IP do servidor que responde por esse nome',
      'Cifra a conexão com o servidor',
      'Guarda as senhas digitadas no site',
      'Comprime as páginas antes de enviá-las',
    ],
    answer: 0,
    explanation:
      'O DNS é o catálogo que traduz nomes em endereços IP; com o IP, o navegador abre a conexão.',
  },
  {
    id: 'q-redes-2',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Redes e web',
    prompt: 'Que método HTTP se usa para **buscar** um recurso sem alterá-lo?',
    options: ['POST', 'GET', 'DELETE', 'PATCH'],
    answer: 1,
    explanation:
      'GET só lê. POST envia dados para processar, DELETE remove e PATCH altera parte do recurso.',
  },
  {
    id: 'q-redes-3',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'truefalse',
    topic: 'Redes e web',
    prompt:
      'Com HTTPS, o conteúdo trocado entre o navegador e o servidor vai cifrado, e quem está no meio da rede não consegue lê-lo.',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'HTTPS é HTTP dentro de uma conexão TLS: o conteúdo vai cifrado, e o certificado prova a identidade do servidor.',
  },
  {
    id: 'q-redes-4',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Redes e web',
    prompt:
      'Uma API cria um pedido com sucesso e devolve o pedido novo no corpo. Que status combina melhor com essa resposta?',
    options: ['204 No Content', '301 Moved Permanently', '400 Bad Request', '201 Created'],
    answer: 3,
    explanation:
      '201 diz que um recurso foi criado. 204 é sucesso sem corpo, 301 é mudança de endereço e 400 é pedido inválido.',
  },
  {
    id: 'q-redes-5',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Redes e web',
    prompt: 'Qual a porta TCP padrão do HTTPS?',
    options: ['443', '80', '22', '3306'],
    answer: 0,
    explanation: 'HTTPS usa a 443; a 80 é do HTTP sem cifra, a 22 do SSH e a 3306 do MySQL.',
  },
  {
    id: 'q-redes-6',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'truefalse',
    topic: 'Redes e web',
    prompt:
      'Um cookie marcado `HttpOnly` não aparece para o JavaScript da página (em `document.cookie`), mas continua indo nos pedidos ao servidor.',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      '`HttpOnly` esconde o cookie dos scripts, o que protege sessões contra roubo por XSS, sem impedir o envio pelo navegador.',
  },
  {
    id: 'q-redes-7',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Redes e web',
    prompt: 'Em `https://loja.exemplo.com.br/busca?q=caju`, que parte é a query string?',
    options: ['/busca', 'loja.exemplo.com.br', '?q=caju', 'https'],
    answer: 2,
    explanation:
      'A query string vem depois do `?` e leva pares nome=valor; `/busca` é o caminho, o resto é o esquema e o host.',
  },
  {
    id: 'q-redes-8',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Redes e web',
    prompt: 'O endereço `192.168.0.10` é de que versão do protocolo IP?',
    options: ['IPv6', 'HTTP/2', 'TCP', 'IPv4'],
    answer: 3,
    explanation:
      'Quatro números de 0 a 255 separados por pontos formam um endereço IPv4; o IPv6 usa grupos hexadecimais separados por dois-pontos.',
  },
  {
    id: 'q-redes-9',
    origem: 'iztu',
    difficulty: 'easy',
    kind: 'choice',
    topic: 'Redes e web',
    prompt:
      'Um visitante sem login pede um recurso que exige autenticação. Que status a API deve devolver?',
    options: ['401 Unauthorized', '403 Forbidden', '404 Not Found', '409 Conflict'],
    answer: 0,
    explanation:
      '401 diz que faltam credenciais válidas. 403 é para quem se identificou mas não tem permissão.',
  },
  {
    id: 'q-redes-10',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Redes e web',
    prompt:
      'Uma página em `https://a.exemplo.com` faz `fetch` para uma API em `https://b.exemplo.com`. O que decide se o script pode ler a resposta?',
    options: [
      'A API precisa autorizar a origem da página com cabeçalhos CORS',
      'A página precisa estar em HTTP, sem S',
      'O servidor da página precisa repassar o pedido',
      'Nada: o navegador sempre deixa ler respostas de outros domínios',
    ],
    answer: 0,
    explanation:
      'Pela política de mesma origem, o navegador só entrega a resposta ao script se ela trouxer `Access-Control-Allow-Origin` aceitando a origem da página.',
  },
  {
    id: 'q-redes-11',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Redes e web',
    prompt:
      'Qual destes métodos HTTP é idempotente pela especificação: repetir o mesmo pedido deixa o servidor no mesmo estado que um pedido só?',
    options: ['POST', 'PATCH', 'PUT'],
    answer: 2,
    explanation:
      'PUT grava o recurso inteiro com o que foi enviado; repetir não muda o resultado. POST não é idempotente, e PATCH não tem essa garantia.',
  },
  {
    id: 'q-redes-12',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'truefalse',
    topic: 'Redes e web',
    prompt:
      'Uma resposta com `Cache-Control: no-store` pode ser guardada pelo navegador para reaproveitar num pedido futuro.',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      '`no-store` proíbe guardar a resposta em qualquer cache. É `no-cache` que deixa guardar, mas exige revalidar antes de usar.',
  },
  {
    id: 'q-redes-13',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Redes e web',
    prompt: 'Que sequência de segmentos abre uma conexão TCP?',
    options: ['ACK, SYN, FIN', 'SYN, SYN-ACK, ACK', 'SYN, ACK, FIN', 'HELLO, OK, START'],
    answer: 1,
    explanation:
      'No aperto de mão em três vias, o cliente pede (SYN), o servidor aceita e pede de volta (SYN-ACK) e o cliente confirma (ACK).',
  },
  {
    id: 'q-redes-14',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Redes e web',
    prompt: 'Além de cifrar os dados, o que o TLS garante numa conexão HTTPS bem configurada?',
    options: [
      'Que o servidor prova ser dono do domínio, com um certificado assinado por uma autoridade confiável',
      'Que o endereço IP do usuário fica escondido do servidor',
      'Que a página carrega mais rápido que em HTTP',
      'Que o servidor não guarda registros de acesso',
    ],
    answer: 0,
    explanation:
      'O navegador confere a cadeia do certificado e o nome do domínio; sem isso, cifrar não impediria falar com um impostor.',
  },
  {
    id: 'q-redes-15',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Redes e web',
    prompt:
      'Um painel de cotações precisa receber cada mudança do servidor assim que ela acontece, e também mandar comandos, numa conexão que fica aberta. O que usar?',
    options: ['Um GET a cada minuto', 'DNS', 'FTP', 'WebSocket'],
    answer: 3,
    explanation:
      'O WebSocket mantém uma conexão aberta nos dois sentidos: o servidor envia quando quiser, sem o cliente perguntar.',
  },
  {
    id: 'q-redes-16',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Redes e web',
    prompt: 'Para que serve o cabeçalho `ETag` junto com `If-None-Match`?',
    options: [
      'Para cifrar o corpo da resposta',
      'Para dizer o idioma da página',
      'Para o servidor responder 304 Not Modified, sem corpo, quando o recurso não mudou',
      'Para limitar quantos pedidos o cliente pode fazer',
    ],
    answer: 2,
    explanation:
      'O cliente reenvia a etiqueta da versão que tem; se ainda for a atual, o servidor só confirma, e o cliente usa a cópia guardada.',
  },
  {
    id: 'q-redes-17',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'truefalse',
    topic: 'Redes e web',
    prompt:
      'Um JWT apenas assinado (sem cifra) esconde o conteúdo: quem intercepta o token não consegue ler os dados dele.',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      'O conteúdo do JWT é só codificado em base64url e qualquer um o lê; a assinatura impede alterar, não ler.',
  },
  {
    id: 'q-redes-18',
    origem: 'iztu',
    difficulty: 'medium',
    kind: 'choice',
    topic: 'Redes e web',
    prompt:
      'Contra qual ataque o atributo `SameSite=Lax` ou `Strict` de um cookie de sessão protege?',
    options: [
      'CSRF (pedido forjado vindo de outro site)',
      'Injeção de SQL',
      'Negação de serviço',
      'Força bruta na senha',
    ],
    answer: 0,
    explanation:
      'Com `SameSite`, o navegador não manda o cookie nos pedidos que outro site dispara por baixo dos panos, como um formulário POST escondido; com `Lax`, só a navegação comum por link ainda o leva.',
  },
  {
    id: 'q-redes-19',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Redes e web',
    prompt:
      'Um campo de comentário mostra o texto do usuário na página. Que medidas impedem um XSS armazenado?',
    options: [
      'Usar HTTPS em todas as páginas',
      'Guardar o comentário com hash',
      'Enviar o formulário por POST em vez de GET',
      'Escapar o texto ao inseri-lo no HTML e usar uma Content Security Policy que barre scripts inline',
    ],
    answer: 3,
    explanation:
      'Escapar faz o navegador tratar `<script>` como texto; a CSP é a segunda barreira se algo escapar. HTTPS, hash e POST não tratam do conteúdo exibido.',
  },
  {
    id: 'q-redes-20',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Redes e web',
    prompt: 'Qual a principal mudança do HTTP/2 em relação ao HTTP/1.1?',
    options: [
      'Troca o TCP pelo UDP',
      'Remove os cabeçalhos das mensagens',
      'Exige WebSocket para todas as páginas',
      'Vários pedidos e respostas intercalados numa só conexão TCP (multiplexação)',
    ],
    answer: 3,
    explanation:
      'O HTTP/2 divide as mensagens em quadros de vários fluxos numa mesma conexão. Trocar TCP por UDP (via QUIC) é do HTTP/3.',
  },
  {
    id: 'q-redes-21',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'truefalse',
    topic: 'Redes e web',
    prompt: 'O HTTP/3 roda sobre TCP, como o HTTP/1.1 e o HTTP/2.',
    options: ['Verdadeiro', 'Falso'],
    answer: 1,
    explanation:
      'O HTTP/3 roda sobre o QUIC, que usa UDP e refaz por cima dele a entrega confiável e a cifra (TLS 1.3), com fluxos independentes.',
  },
  {
    id: 'q-redes-22',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Redes e web',
    prompt:
      'No HTTP/2 sobre TCP, por que um único pacote perdido atrasa todos os fluxos da conexão?',
    options: [
      'O servidor cancela todos os fluxos quando um falha',
      'O TCP entrega os bytes em ordem e segura tudo o que chegou depois do pacote perdido até ele ser reenviado',
      'O navegador abre uma conexão nova para cada pacote perdido',
      'O HTTP/2 manda todos os fluxos num pacote só',
    ],
    answer: 1,
    explanation:
      'É o bloqueio pela cabeça da fila no transporte: o TCP não sabe que os bytes de trás são de outro fluxo. O QUIC resolve isso tratando cada fluxo à parte.',
  },
  {
    id: 'q-redes-23',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Redes e web',
    prompt:
      'Você troca o IP para onde um domínio aponta, e por algumas horas parte dos usuários ainda chega ao servidor antigo. Qual a causa mais provável?',
    options: [
      'O certificado TLS ainda aponta para o IP antigo',
      'Os navegadores gravam o IP no cookie de sessão',
      'Resolvedores de DNS guardaram a resposta antiga e só a descartam quando o TTL dela vence',
      'O servidor antigo redireciona os pedidos para ele mesmo',
    ],
    answer: 2,
    explanation:
      'Cada resposta de DNS traz um TTL e pode ficar em cache até ele vencer; baixar o TTL antes da troca encurta a transição.',
  },
  {
    id: 'q-redes-24',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Redes e web',
    prompt:
      'Quando o navegador manda um pedido `OPTIONS` (preflight) antes de um pedido para outra origem?',
    options: [
      'Sempre, antes de qualquer pedido para outra origem',
      'Só quando a página está em HTTP',
      'Só quando o servidor responde com erro',
      'Quando o pedido não é "simples": por exemplo, usa PUT ou envia `Content-Type: application/json`',
    ],
    answer: 3,
    explanation:
      'GET, HEAD e POST com tipos de formulário e cabeçalhos comuns vão direto; o resto exige que o servidor aprove antes, na resposta ao `OPTIONS`.',
  },
  {
    id: 'q-redes-25',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Redes e web',
    prompt:
      'Por que guardar o token de sessão no `localStorage` é mais arriscado que num cookie `HttpOnly`?',
    options: [
      'Qualquer script que rode na página, inclusive um injetado por XSS, consegue lê-lo e enviá-lo para fora',
      'O `localStorage` é enviado em todo pedido, até para outros sites',
      'O `localStorage` apaga os dados ao fechar a aba',
      'O `localStorage` só aceita números',
    ],
    answer: 0,
    explanation:
      'O `localStorage` é acessível a todo JavaScript da origem; o cookie `HttpOnly` não pode ser lido por scripts.',
  },
  {
    id: 'q-redes-26',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'truefalse',
    topic: 'Redes e web',
    prompt:
      'Num redirecionamento 307, o navegador repete o pedido no endereço novo com o mesmo método e o mesmo corpo; num 302, ele pode trocar um POST por GET.',
    options: ['Verdadeiro', 'Falso'],
    answer: 0,
    explanation:
      'O 307 foi criado justamente para proibir a troca de método que os navegadores faziam com o 302 (o 308 é o equivalente permanente).',
  },
  {
    id: 'q-redes-27',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Redes e web',
    prompt:
      'Uma API limita cada cliente a 100 pedidos por minuto. Que status ela deve devolver ao pedido que passa do limite?',
    options: [
      '503 Service Unavailable',
      '403 Forbidden',
      '429 Too Many Requests',
      '400 Bad Request',
    ],
    answer: 2,
    explanation:
      '429 diz que aquele cliente pediu demais; pode vir com `Retry-After` dizendo quando tentar de novo. 503 é o serviço indisponível para todos.',
  },
  {
    id: 'q-redes-28',
    origem: 'iztu',
    difficulty: 'hard',
    kind: 'choice',
    topic: 'Redes e web',
    prompt: 'No começo de uma conexão TCP, como se comporta a janela de congestionamento?',
    options: [
      'Começa no tamanho máximo e diminui aos poucos',
      'Fica fixa durante toda a conexão',
      'É escolhida pelo servidor de DNS',
      'Começa pequena e cresce rápido a cada confirmação recebida (partida lenta), até haver perda ou chegar a um limite',
    ],
    answer: 3,
    explanation:
      'Na partida lenta, cada confirmação aumenta a janela, que quase dobra a cada ida e volta; uma perda faz o TCP reduzir o ritmo.',
  },
]
