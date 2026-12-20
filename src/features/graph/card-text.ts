import { splitFrontmatter } from '@/vault'

// What the card of a chosen note says besides its name: the first words of the note as they read
// (no frontmatter, no marks, no code), and the folder it is in.

/**
 * How much of a note is looked at: its first characters, each line's first characters, and
 * the words gathered (a few times what the card shows). The card shows a few lines, and a long
 * note, or one long line, must not hold the page while they are found.
 */
const READ_CHARS = 8 * 1024
const LINE_CHARS = 2000
const GATHER = 1.5

/** The base name of a link's target, without '.md'. */
function linkName(target: string): string {
  const path = target.split('#')[0] ?? target
  return (path.split('/').at(-1) ?? path).replace(/\.md$/iu, '')
}

/**
 * The start of the note `text` as plain words, at most `limit` characters (cut at a word, with an
 * ellipsis): the frontmatter, a first heading that only repeats `title`, code blocks, images,
 * embeds and HTML tags go; links read as their words; the marks of emphasis go.
 */
export function noteExcerpt(text: string, title: string, limit = 220): string {
  const body = splitFrontmatter(text.replace(/\r\n?/gu, '\n')).body.slice(0, READ_CHARS)
  const lines: string[] = []
  let gathered = 0
  let fenced = false
  let first = true
  for (const whole of body.split('\n')) {
    if (gathered > limit * GATHER) break
    const raw = whole.length > LINE_CHARS ? whole.slice(0, LINE_CHARS) : whole
    if (/^\s*(```|~~~)/u.test(raw)) {
      fenced = !fenced
      continue
    }
    if (fenced) continue
    const heading = /^\s*#{1,6}\s+(.*)$/u.exec(raw)
    if (first && heading !== null && raw.trim() !== '') {
      first = false
      if ((heading[1] ?? '').trim().toLocaleLowerCase('pt-BR') === title.toLocaleLowerCase('pt-BR'))
        continue
    }
    if (raw.trim() !== '') first = false
    lines.push(
      raw
        .replace(/^\s*#{1,6}\s+/u, '')
        .replace(/^\s*>\s?/u, '')
        .replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/u, '')
        .replace(/!\[\[[^\]]{0,300}\]\]/gu, '')
        .replace(/!\[[^\]]{0,300}\]\([^)]{0,300}\)/gu, '')
        .replace(/\[\[([^\]|]{1,300})\|([^\]]{1,300})\]\]/gu, '$2')
        .replace(/\[\[([^\]]{1,300})\]\]/gu, (_, target: string) => linkName(target))
        .replace(/\[([^\]]{0,300})\]\([^)]{0,300}\)/gu, '$1')
        .replace(/<[^>]{1,300}>/gu, '')
        .replace(/`([^`]{1,300})`/gu, '$1')
        .replace(/(\*\*|__|~~|==)(?=\S)(.{1,200}?)(?<=\S)\1/gu, '$2')
        .replace(/(^|[^\w*])\*(?=\S)([^*]{1,200}?)(?<=\S)\*(?![\w*])/gu, '$1$2')
        .replace(/(^|[^\w_])_(?=\S)([^_]{1,200}?)(?<=\S)_(?![\w_])/gu, '$1$2'),
    )
    gathered += lines.at(-1)?.length ?? 0
  }
  const words = lines.join(' ').replace(/\s+/gu, ' ').trim()
  if (words.length <= limit) return words
  const cut = words.slice(0, limit)
  const space = cut.lastIndexOf(' ')
  return `${(space > limit * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.–-]+$/u, '')}…`
}

/** The folder of the note at `path` ('' at the vault's root). */
export function folderOf(path: string): string {
  const slash = path.lastIndexOf('/')
  return slash === -1 ? '' : path.slice(0, slash)
}
