# Iztu · Dobra

[Guia visual](guia.html) · [Cores e tipos em CSS](tokens.css) · [Assinatura vetorial](logos/iztu-claro.svg)

O Z é uma tira dobrada. Ele amarra duas ações de quem estuda no Iztu, escrever uma nota e reencontrar o trecho como pergunta. A assinatura usa os contornos de Albert Sans com espaçamento próprio.

## Arquivos

Em `logos/`, escolha o desenho e o fundo. “Claro” e “escuro” descrevem **o fundo**. Os três arquivos de cada linha têm o mesmo enquadramento. São vetores sem texto dependente de fonte.

| Uso                       | Fundo claro                                | Fundo escuro                                 | Uma tinta                                |
| ------------------------- | ------------------------------------------ | -------------------------------------------- | ---------------------------------------- |
| Cabeçalho e apresentações | [iztu-claro](logos/iztu-claro.svg)         | [iztu-escuro](logos/iztu-escuro.svg)         | [iztu-mono](logos/iztu-mono.svg)         |
| Avatar e marcador         | [simbolo-claro](logos/simbolo-claro.svg)   | [simbolo-escuro](logos/simbolo-escuro.svg)   | [simbolo-mono](logos/simbolo-mono.svg)   |
| Nome isolado              | [logotipo-claro](logos/logotipo-claro.svg) | [logotipo-escuro](logos/logotipo-escuro.svg) | [logotipo-mono](logos/logotipo-mono.svg) |

- Use a assinatura a partir de 88 px de largura e o nome a partir de 52 px. Reserve ao redor de cada um ao menos metade da altura do I. Preserve proporções, alinhamento e cortes. Em SVG inline, a versão mono herda `currentColor`. Para um arquivo externo, escolha a versão com tinta fixa.
- Abaixo de 24 px prefira [favicon.svg](icons/favicon.svg). Os dois recortes diagonais foram abertos para tamanhos pequenos. Há PNGs a [16](icons/favicon-16.png) e [32 px](icons/favicon-32.png).
- [app.svg](icons/app.svg) ocupa um quadrado opaco. O sistema pode aplicar sua própria máscara. PNGs em [180](icons/app-180.png), [192](icons/app-192.png), [512](icons/app-512.png) e [1024 px](icons/app-1024.png).
- Em superfícies claras, use tinta preta sobre céu, areia, papel ou amarelo. No escuro, use papel sobre azul profundo. Reserve o magenta para a indicação de foco ou a lacuna. Destaques amarelos recebem texto preto.
- A página de demonstração fica em `guia.html`. Abra localmente com as pastas vizinhas intactas. O site importa os tipos, os tokens e a assinatura diretamente daqui. O favicon, o ícone de toque e o ícone alternativo para capturas têm cópias em `site/`.

## Tipos e direitos

Albert Sans (100–900) estrutura os títulos e a interface. Lora (400–700) marca o conteúdo de estudo. Os WOFF2 latinos variáveis vieram de Fontsource 5.3.1, pacotes `@fontsource-variable/albert-sans` e `@fontsource-variable/lora`, sem modificações. Distribua os arquivos com as respectivas licenças SIL OFL 1.1, que permitem uso comercial.

- [Albert Sans](fonts/albert-sans.woff2) · [licença](fonts/albertsans-OFL.txt)
- [Lora](fonts/lora.woff2) · [licença](fonts/lora-OFL.txt)

A licença das fontes cobre apenas as fontes. A marca e o produto seguem os direitos reservados do projeto.
