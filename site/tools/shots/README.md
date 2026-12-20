# Telas do app para o site

Capturas reais do study-dom, tiradas do build de produção (`dist/`, servido em `/iztu/app/`, o endereço do app no GitHub Pages) num Chromium sem janela, sobre um cofre de demonstração **sintético**.

## Rodar

Da raiz do repositório, com o `node_modules` da raiz (o Playwright e o Chromium do projeto):

```
npm run build
node site/tools/shots/capture.ts            # todas as capturas
node site/tools/shots/capture.ts revisao    # só as que têm "revisao" no nome do arquivo
node site/tools/shots/capture.ts destaque- --dark   # as que têm qualquer um dos trechos
```

As imagens e o `manifest.json` vão para `site/src/assets/shots/`. Uma rodada completa leva uns 10 minutos (121 imagens em 578 s num PC com Windows; o Python dos problemas roda de verdade, pelo Pyodide do próprio build). Antes de cada imagem o app é descarregado e as preferências do aparelho são zeradas e escritas de novo, para que nada de uma captura (sessão de foco, modo Atenção, árvore recolhida, painéis) vaze para a seguinte.

`node site/tools/shots/check.ts <pasta>` abre o cofre, imprime o que a tela "Saúde dos dados" acha dele e salva uma imagem de cada área na pasta: serve para conferir o cofre depois de mexer no conteúdo.

## Como o cofre entra no app

- `demo-vault/` tem os arquivos escritos à mão, no formato do cofre (`notes/`, `problems/`, `courses/`, `tracks/`, `flashcards/`, `questions/`, `blog/`, `Leituras/`, `boards/`). O quadro `boards/Buscas em grafos.canvas` é JSON Canvas com post-its, formas, um texto livre e setas. Datas e ids são marcadores: `{{d:-3}}` vira a data de três dias atrás, `{{t:-3@20:40}}` o instante, `{{id:chave}}` um ULID estável.
- `lib/vault.ts` monta o cofre para o momento da captura: troca os marcadores, acrescenta `.studydom/vault.json`, `settings.json` (perfil, seções da árvore, categorias), a aparência das pastas, notas diárias, os dois desenhos (`lib/drawings.ts`), a imagem da nota (desenhada em HTML e fotografada, `lib/image.ts`) e o histórico de estudo de uns sete meses no log do aparelho (`.studydom/log/<aparelho>/AAAA-MM.jsonl`), coerente com os arquivos, com as respostas já dadas às questões.
- `lib/app.ts` grava tudo isso no armazenamento privado do navegador (OPFS), exatamente onde o app guarda um cofre que ele mesmo criou, e as preferências do aparelho no IndexedDB do app. Depois abre o app normalmente.
- `lib/demo.ts`, ao abrir, adiciona o acervo de Fontes como uma pessoa faria (o botão "Acervos" e, no painel, "Adicionar"): as 25 categorias são as do próprio app, gravadas por ele em `fontes/`, e o "Onde estudar" dos roadmaps as encontra.
- O relógio da página fica parado no momento da captura (`page.clock.setFixedTime`), então "hoje" bate com o histórico e o timer de foco não anda entre o abrir e o fotografar. Fuso: America/Sao_Paulo.

Nada de dado pessoal: a pessoa do cofre ("Marina") é inventada. Os oito problemas e os dois primeiros cursos vêm dos exemplos sintéticos do projeto (com ids e categorias acrescentados); o resto foi escrito para cá, inclusive os dois cursos curtos ("Python para backend" e "SQL na prática"; desde que a área Cursos saiu do app, os cursos abrem como notas e alimentam "Dos cursos" em Questões e a próxima aula de "Estudar agora"), o quadro e o banco de questões (`questions/`: as matérias Redes e Bancos de dados, quatro temas, múltipla escolha e certo ou errado).

## Capturas

A lista está em `shots.ts`: endereço, o que fazer na tela, recorte e a descrição em pt-BR, que vai para o manifesto como texto alternativo. Telas inteiras de 1440 × 900 usam escala 2×. As de telefone de 390 × 844 usam 3× para manter o texto nítido em telas de alta densidade.

- `run` que devolve um elemento fotografa só ele (`recorte-*`); que devolve um retângulo fotografa esse trecho da janela (`destaque-*`, recortes largos para os blocos grandes da página inicial, com pelo menos 1600 px de largura). Algumas usam uma janela maior ou menor (`viewport`) para caber o que interessa.
- `undo` desfaz o que a captura escreveu no cofre (o "/" do menu de blocos, os arquivos de "saude-achados", a aula e o item da lixeira de "claude-lixeira", as áreas ocultas de "configuracoes-areas", as respostas das práticas de "questoes-pratica" e "questoes-resultado"), para as seguintes verem o cofre como antes.
- "claude-lixeira" é uma edição de verdade pelo servidor MCP montado (`npm run build:mcp` antes, na raiz): `lib/mcp.ts` copia os textos do cofre da página para uma pasta temporária, inicia `dist-mcp/study-dom-mcp.js` nela por stdio, lê o roadmap "Backend com Python" com `get_roadmap` e muda a descrição dele com `update_roadmap` a partir da revisão lida; o roadmap editado e a versão anterior que o servidor guardou na lixeira voltam para o cofre da página, e a captura fotografa a Lixeira. O relógio da página vai para logo depois da edição (a idade mostrada é a real) e volta no `undo`.
- Grupos, na ordem: telas inteiras (entre elas Fontes, uma categoria, os filtros, o quadro, o quadro com um post-it escolhido, a vista em lista, uma aula aberta como nota e o modo Enxuto), temas, escuro, recortes, telefone, mais telas (código executado, menu "/", Configurações › Dados, problema na revisão), destaques, a Lixeira depois de uma edição pelo servidor MCP, as listas ("Áreas do app" com duas áreas ocultas e as Questões: a lista com "Montar a prática", uma questão respondida e o resultado, claro e escuro), variantes escuras e, por último, `problema-licao` (claro e escuro), que registra uma tentativa no log (todas as capturas depois dela contariam essa tentativa).
- Nenhuma requisição sai da máquina durante a captura: o contexto do navegador recusa qualquer endereço que não seja o servidor local. O painel de música só lista as playlists guardadas (ids sintéticos); nada toca.
