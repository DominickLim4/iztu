// Resumo do dia: an example plugin for Iztu (API version 1, see src/plugins/api.d.ts) that writes.
//
// - It follows the notes opened today (`noteOpened`) and keeps the list in its settings, so the
//   list survives closing the app.
// - The command "Escrever o resumo de hoje" writes "Resumo do dia/<AAAA-MM-DD>.md" with links to
//   them: it creates the note the first time and changes it after, over the revision it read (if
//   you wrote under "Suas anotações", that stays).
// - Each summary written is an event `plugin.resumo-do-dia.resumo-escrito` in the log.
//
// It declares `commands`, `notesRead` (to hear which note was opened and to read its own summary),
// `notesWrite` only for its folder, `log` and `settings` in plugin.json. main.js runs as a classic
// script in a worker: no `import`, no top-level `await`.

const FOLDER = 'Resumo do dia'
/** Everything below this heading is yours: the plugin rewrites only what comes before it. */
const MARK = '## Suas anotações'

/** Today as AAAA-MM-DD, in this device's time zone. */
function today() {
  const now = new Date()
  const pad = (value) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** What it keeps in settings: { day, opened: [paths] }, started afresh each day. */
let kept = { day: today(), opened: [] }

async function load() {
  const saved = await iztu.settings.get()
  if (saved !== null && saved.day === today() && Array.isArray(saved.opened)) kept = saved
}

async function save() {
  try {
    await iztu.settings.set(kept)
  } catch (error) {
    // Changed on another device since: take theirs, then add ours again.
    if (error.code !== 'conflict') throw error
    const mine = kept.opened
    await load()
    for (const path of mine) if (!kept.opened.includes(path)) kept.opened.push(path)
    await iztu.settings.set(kept)
  }
}

function summary(day, opened, rest) {
  const lines = [`# Resumo de ${day.split('-').reverse().join('/')}`, '']
  if (opened.length === 0) lines.push('Nenhuma nota aberta hoje.')
  else {
    lines.push(`Notas abertas hoje (${opened.length}):`, '')
    for (const path of opened) lines.push(`- [[${path.replace(/\.md$/u, '')}]]`)
  }
  lines.push('', MARK, '', rest)
  return `${lines.join('\n').trimEnd()}\n`
}

async function writeSummary() {
  if (kept.day !== today()) kept = { day: today(), opened: [] }
  const opened = kept.opened.filter((path) => !path.startsWith(`${FOLDER}/`))
  const path = `${FOLDER}/${kept.day}.md`
  let current = null
  try {
    current = await iztu.notes.read(path)
  } catch (error) {
    if (error.code !== 'not-found') throw error
  }
  // What you wrote below the mark stays.
  const at = current === null ? -1 : current.text.indexOf(MARK)
  const rest = at === -1 ? '' : current.text.slice(at + MARK.length).trim()
  const text = summary(kept.day, opened, rest)
  await iztu.notes.write(path, text, current === null ? {} : { revision: current.revision })
  await iztu.log.append('resumo-escrito', { dia: kept.day, notas: opened.length })
  await iztu.ui.notify(`resumo de hoje gravado em ${path}.`)
}

iztu.on('noteOpened', ({ path }) => {
  if (kept.day !== today()) kept = { day: today(), opened: [] }
  if (kept.opened.includes(path)) return
  kept.opened.push(path)
  save().catch(() => {})
})

load()
  .catch(() => {})
  .then(() =>
    iztu.commands.register({
      name: 'escrever',
      title: 'Escrever o resumo de hoje',
      run: writeSummary,
    }),
  )
