// Contagem de leitura: an example plugin for Iztu (API version 1, see src/plugins/api.d.ts).
//
// - A fenced block ```contagem in a note is drawn as the words of the text inside it and about how
//   long it takes to read. The note keeps its text: the block is still Markdown.
// - Its block on Início says how many blocks it counted since it started, with a button that
//   starts the count again.
//
// It reads no note: it declares only `home` and `blocks` in plugin.json. main.js runs as a classic
// script in a worker: no `import`, no top-level `await`.

/** Words read per minute, for the reading time. */
const WORDS_PER_MINUTE = 200

let counted = 0
let total = 0

function countWords(text) {
  const words = text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)
  return words === null ? 0 : words.length
}

function plural(count, one, many) {
  return `${count.toLocaleString('pt-BR')} ${count === 1 ? one : many}`
}

function readingTime(words) {
  if (words === 0) return 'nada para ler'
  const minutes = Math.max(1, Math.round(words / WORDS_PER_MINUTE))
  return `cerca de ${plural(minutes, 'minuto', 'minutos')} de leitura`
}

function showHome() {
  const line =
    counted === 0
      ? 'Escreva um bloco ```contagem numa nota, com um texto dentro, para ver as palavras e o tempo de leitura.'
      : `${plural(counted, 'bloco contado', 'blocos contados')} desde que o plugin ligou: ${plural(total, 'palavra', 'palavras')}, ${readingTime(total)}.`
  const children = [{ type: 'text', text: line }]
  if (counted > 0) children.push({ type: 'button', label: 'Zerar a contagem', action: 'zerar' })
  return iztu.home.show({ type: 'stack', children })
}

iztu.blocks.render('contagem', (text) => {
  const words = countWords(text)
  counted += 1
  total += words
  void showHome()
  return {
    type: 'stack',
    children: [
      { type: 'heading', level: 3, text: plural(words, 'palavra', 'palavras') },
      { type: 'text', text: readingTime(words) },
    ],
  }
})

iztu.on('action', ({ action, from }) => {
  if (from !== 'home' || action !== 'zerar') return
  counted = 0
  total = 0
  void showHome()
})

void showHome()
