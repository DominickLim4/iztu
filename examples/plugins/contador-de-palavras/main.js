// Contador de palavras: an example plugin for Iztu (API version 1, see src/plugins/api.d.ts).
//
// - The command "Contar a nota aberta" says how many words the note open now has.
// - Its panel counts the words of every note in a folder, and shows the note open now.
// - It follows the notes opened (`noteOpened`) to know which one is open.
//
// It only reads notes: it declares `commands`, `panel` and `notesRead` in plugin.json. main.js runs
// as a classic script in a worker: no `import`, no top-level `await`.

/** The note open now, as the app last said; null before any. */
let openNote = null
/** The folder counted last, and what was found there. */
let folder = ''
let counted = null

/** Words in a note's text, without its frontmatter. */
function countWords(text) {
  const body = text.replace(/^---\n[\s\S]*?\n---\n/u, '')
  const words = body.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)
  return words === null ? 0 : words.length
}

function plural(count, one, many) {
  return `${count.toLocaleString('pt-BR')} ${count === 1 ? one : many}`
}

async function countOpenNote() {
  if (openNote === null) return null
  const note = await iztu.notes.read(openNote)
  return { path: note.path, words: countWords(note.text) }
}

async function countFolder(name) {
  const notes = await iztu.notes.list(name)
  const rows = []
  for (const entry of notes) {
    const note = await iztu.notes.read(entry.path)
    rows.push({ path: entry.path, title: entry.title, words: countWords(note.text) })
  }
  rows.sort((a, b) => b.words - a.words)
  return rows
}

async function show() {
  const children = [{ type: 'heading', level: 2, text: 'Nota aberta' }]
  const open = await countOpenNote().catch(() => null)
  children.push(
    open === null
      ? { type: 'text', text: 'Abra uma nota para ver quantas palavras ela tem.' }
      : {
          type: 'row',
          children: [
            { type: 'link', note: open.path },
            { type: 'text', text: plural(open.words, 'palavra', 'palavras') },
          ],
        },
  )
  children.push({ type: 'divider' })
  children.push({ type: 'heading', level: 2, text: 'Palavras por pasta' })
  children.push({
    type: 'row',
    children: [
      {
        type: 'field',
        name: 'pasta',
        label: 'Pasta (vazio: todas as notas)',
        kind: 'text',
        value: folder,
      },
      { type: 'button', label: 'Contar', action: 'contar' },
    ],
  })
  if (counted !== null) {
    if (counted.error !== undefined) {
      children.push({ type: 'text', text: counted.error })
    } else {
      const total = counted.rows.reduce((sum, row) => sum + row.words, 0)
      children.push({
        type: 'text',
        text: `${plural(counted.rows.length, 'nota', 'notas')}, ${plural(total, 'palavra', 'palavras')} ao todo.`,
      })
      children.push({
        type: 'list',
        items: counted.rows.slice(0, 50).map((row) => ({
          type: 'row',
          children: [
            { type: 'link', note: row.path, label: row.title },
            { type: 'text', text: plural(row.words, 'palavra', 'palavras') },
          ],
        })),
      })
    }
  }
  await iztu.ui.show({ type: 'stack', children })
}

iztu.on('noteOpened', ({ path }) => {
  openNote = path
  show()
})

iztu.on('action', async ({ action, values }) => {
  if (action !== 'contar') return
  folder = typeof values.pasta === 'string' ? values.pasta.trim() : ''
  try {
    counted = { rows: await countFolder(folder) }
  } catch (error) {
    counted = { error: `Não deu para contar “${folder}”: ${error.message}` }
  }
  await show()
})

iztu.commands.register({
  name: 'contar-nota',
  title: 'Contar a nota aberta',
  async run() {
    const open = await countOpenNote()
    await iztu.ui.notify(
      open === null
        ? 'Nenhuma nota aberta.'
        : `${plural(open.words, 'palavra', 'palavras')} em ${open.path.replace(/^.*\//u, '')}.`,
    )
  },
})

show()
