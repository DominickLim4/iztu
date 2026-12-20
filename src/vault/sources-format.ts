import type { VaultPath } from '@/platform/types'
import { DELIMITER } from './frontmatter-block'
import { frontmatterYamlOf, setFrontmatterYaml } from './frontmatter-edit'
import { frontmatterFields, ownField } from './indexer/frontmatter'
import { joinFrontmatter, splitFrontmatter } from './notes'
import { safeReadingUrl } from './readings'

// Fontes: a guide of links to other websites, one Markdown file per category in fontes/, legible
// (and editable) in any Markdown editor. The grammar, line by line:
//
//   ---
//   type: sources                 required: what makes the file a guide
//   id: 01J…                      a ULID, written when the app creates the guide
//   title: Treino de algoritmos   the guide's name (else the file's name)
//   icon: dumbbell                optional: one of SOURCE_ICONS (else the default)
//   group: fundamentos            optional: the theme group it is shown in (a word or a name;
//                                 the screen knows the groups, an unknown one goes to "Outras")
//   tags: [algoritmos, leetcode]  optional: what it is about, read to match roadmaps
//   order: 10                     optional: its place among the guides (lowest first)
//   ---
//   Uma frase do que é o guia.    the first paragraph before anything else: `about`
//
//   > [!tip] Por onde começar     optional: the first callout before the first section or link,
//   > A ordem sugerida…            its title and its lines: `start`
//
//   ## Para praticar              a section: a level-2 heading; links before any heading belong
//   - [Nome](https://…) — Para que serve. [pago] [en]    to a section without a title
//
// A link is a list item that is only a Markdown link, then, optionally, a dash ('—', '–' or '-')
// and a description, and markers in square brackets at the end of the line. Inside the name and
// the description, '\[' and '\]' are literal brackets (a description never ends in a marker by
// accident). Only http and https links count; any other item, line, paragraph or heading is kept
// as it is and ignored. Nothing in a fenced code block counts.
//
// The app edits a guide line by line (see the edits below): adding, changing, moving or deleting a
// link touches that link's line and nothing else, and the frontmatter is changed key by key, so a
// guide written by hand keeps everything the app does not read. Light: no YAML at the top (the
// frontmatter is read by the index's reader, which the screen's code loads anyway).

export const SOURCES_TYPE = 'sources'
export const SOURCES_DIR = 'fontes'

/** The markers the app knows, in the order it offers them; others are kept and shown as written. */
export const SOURCE_MARKERS = [
  'pago',
  'pt',
  'en',
  'curso',
  'vídeo',
  'prática',
  'interativo',
  'livro',
  'artigo',
  'guia',
] as const
export type KnownMarker = (typeof SOURCE_MARKERS)[number]

/** The icons a guide may name (lucide names); anything else falls back to the default. */
export const SOURCE_ICONS = [
  'library',
  'dumbbell',
  'graduation-cap',
  'code',
  'braces',
  'file-code',
  'atom',
  'layers',
  'server',
  'network',
  'database',
  'cloud',
  'infinity',
  'container',
  'boxes',
  'blocks',
  'puzzle',
  'smartphone',
  'test-tube',
  'palette',
  'paintbrush',
  'git-branch',
  'messages-square',
  'brain',
  'book-open',
  'compass',
  'rocket',
  'shield',
  'terminal',
  'workflow',
] as const
export type SourceIcon = (typeof SOURCE_ICONS)[number]

export const SOURCE_LIMITS = {
  maxName: 200,
  maxAbout: 600,
  maxMarker: 24,
  maxMarkers: 12,
  maxTitle: 120,
  maxGuideAbout: 600,
  maxStart: 1200,
  maxTags: 40,
  maxGroup: 60,
  /** A guide file larger than this is not read (it is listed as unreadable). */
  maxFileSize: 512 * 1024,
} as const

export interface SourceLink {
  name: string
  /** Always a safe http(s) link (see safeReadingUrl). */
  url: string
  /** The description; '' when there is none. */
  about: string
  /** As written, lower case, each once; known ones in their canonical spelling. */
  markers: string[]
  /** Its line in the file (0 for the first line of the file, frontmatter included). */
  line: number
}

export interface SourceSection {
  /** Null for the links before the first heading. */
  title: string | null
  /** The heading's line; null for the section without a title. */
  line: number | null
  links: SourceLink[]
}

export interface SourceProblem {
  line: number
  message: string
}

export interface SourceGuide {
  id?: string
  /** The frontmatter `title`, else `fallbackTitle`. */
  title: string
  icon?: SourceIcon
  /** The frontmatter `group`, as written (trimmed); the screen decides what it means. */
  group?: string
  tags: string[]
  order?: number
  /** The first paragraph of the body, joined on one line; '' when none. */
  about: string
  start: { title: string; text: string } | null
  /** In file order; the section without a title, when it has links, first. */
  sections: SourceSection[]
  /** Lines that look like links but do not count (not http or https, too long…). */
  problems: SourceProblem[]
}

/** What a guide's frontmatter must say to be one. */
export function isSourcesText(text: string): boolean {
  const { frontmatterRaw } = splitFrontmatter(text)
  const fields = frontmatterFields(frontmatterRaw)
  return !('problem' in fields) && ownField(fields.data, 'type') === SOURCES_TYPE
}

// ---- markers ------------------------------------------------------------------------------------

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

const KNOWN_BY_FOLD = new Map<string, KnownMarker>(SOURCE_MARKERS.map((m) => [fold(m), m]))
/** Spellings people write for the known markers. */
const ALIASES: Readonly<Record<string, KnownMarker>> = {
  video: 'vídeo',
  pratica: 'prática',
  exercicios: 'prática',
  paid: 'pago',
  'pt-br': 'pt',
  portugues: 'pt',
  ingles: 'en',
  course: 'curso',
  book: 'livro',
  article: 'artigo',
  interactive: 'interativo',
}

/** A marker as kept: lower case NFC, the known ones in their canonical spelling; null when empty. */
export function normalizeMarker(marker: string): string | null {
  const text = marker.trim().replace(/\s+/gu, ' ').normalize('NFC').toLowerCase()
  if (text === '' || text.length > SOURCE_LIMITS.maxMarker || /[[\]\\]/u.test(text)) return null
  const folded = fold(text)
  return KNOWN_BY_FOLD.get(folded) ?? ALIASES[folded] ?? text
}

export function isKnownMarker(marker: string): marker is KnownMarker {
  return (SOURCE_MARKERS as readonly string[]).includes(marker)
}

function cleanMarkers(markers: readonly string[]): string[] {
  const kept: string[] = []
  for (const marker of markers) {
    const normal = normalizeMarker(marker)
    if (normal !== null && !kept.includes(normal) && kept.length < SOURCE_LIMITS.maxMarkers) {
      kept.push(normal)
    }
  }
  return kept
}

// ---- one link's line ----------------------------------------------------------------------------

function unescape(text: string): string {
  return text.replace(/\\([[\]\\])/gu, '$1')
}

function escape(text: string): string {
  return text.replace(/[[\]\\]/gu, (char) => `\\${char}`)
}

function oneLine(text: string): string {
  return text.replace(/\s+/gu, ' ').trim()
}

/** The end of the link text that starts after '[' at `from`: the index of its ']', or -1. */
function closingBracket(line: string, from: number): number {
  for (let at = from; at < line.length; at++) {
    const char = line[at]
    if (char === '\\') at++
    else if (char === '[') return -1
    else if (char === ']') return at
  }
  return -1
}

/** The end of a link destination that starts after '(' at `from` (parentheses balanced), or -1. */
function closingParen(line: string, from: number): number {
  let depth = 0
  for (let at = from; at < line.length; at++) {
    const char = line[at]
    if (char === ' ' || char === '\t') return -1
    if (char === '(') depth++
    else if (char === ')') {
      if (depth === 0) return at
      depth--
    }
  }
  return -1
}

/** The trailing markers of `rest` (unescaped brackets at its end), and what comes before them. */
function trailingMarkers(rest: string): { text: string; markers: string[] } {
  let text = rest.trimEnd()
  const found: string[] = []
  for (;;) {
    if (!text.endsWith(']') || text.endsWith('\\]')) break
    const open = text.lastIndexOf('[')
    if (open === -1 || (open > 0 && text[open - 1] === '\\')) break
    const inner = text.slice(open + 1, -1)
    if (/[[\]\\]/u.test(inner) || inner.trim() === '' || inner.length > SOURCE_LIMITS.maxMarker) {
      break
    }
    if (open > 0 && !/\s/u.test(text[open - 1] ?? '')) break
    found.unshift(inner)
    text = text.slice(0, open).trimEnd()
  }
  return { text, markers: found }
}

const ITEM = /^\s{0,3}[-*+]\s+\[/u
const DASH = /^\s*[—–-]\s*/u

type LinkLine =
  | { kind: 'link'; name: string; url: string; about: string; markers: string[] }
  | { kind: 'bad'; message: string }
  | null

/** What a body line is as a link: a link, a link that does not count (why), or not one (null). */
export function readLinkLine(line: string): LinkLine {
  const item = ITEM.exec(line)
  if (item === null) return null
  const nameStart = item[0].length
  const nameEnd = closingBracket(line, nameStart)
  if (nameEnd === -1 || line[nameEnd + 1] !== '(') return null
  const urlEnd = closingParen(line, nameEnd + 2)
  if (urlEnd === -1) return null
  const name = oneLine(unescape(line.slice(nameStart, nameEnd)))
  const rawUrl = line.slice(nameEnd + 2, urlEnd).replace(/^<(.*)>$/u, '$1')
  let rest = line.slice(urlEnd + 1)
  if (rest !== '' && !/^\s/u.test(rest)) return null
  const { text, markers } = trailingMarkers(rest)
  rest = text.replace(DASH, '')
  if (name === '') return { kind: 'bad', message: 'link without a name' }
  if (name.length > SOURCE_LIMITS.maxName) return { kind: 'bad', message: 'name too long' }
  const url = safeReadingUrl(rawUrl)
  if (url === null) return { kind: 'bad', message: 'not an http or https link' }
  return {
    kind: 'link',
    name,
    url,
    about: oneLine(unescape(rest)).slice(0, SOURCE_LIMITS.maxAbout),
    markers: cleanMarkers(markers),
  }
}

/** A link as its line is written: what readLinkLine reads back as the same link. */
export function linkLine(link: Pick<SourceLink, 'name' | 'url' | 'about' | 'markers'>): string {
  const code = (char: string) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  // Parentheses stay as they are when they pair up (the reader balances them), else are encoded.
  const balanced =
    closingParen(`${link.url.replace(/[ \t]/gu, '')})`, 0) ===
    link.url.replace(/[ \t]/gu, '').length
  const url = link.url.replace(balanced ? /[ \t<>]/gu : /[ \t()<>]/gu, code)
  const about = oneLine(link.about)
  const markers = cleanMarkers(link.markers)
  return [
    `- [${escape(oneLine(link.name))}](${url})`,
    about === '' ? '' : ` — ${escape(about)}`,
    ...markers.map((marker) => ` [${marker}]`),
  ].join('')
}

/** Why a link typed in the app cannot be written; empty when it can. */
export function linkInputProblems(
  link: Pick<SourceLink, 'name' | 'url' | 'about'>,
): ('name' | 'url')[] {
  const problems: ('name' | 'url')[] = []
  const name = oneLine(link.name)
  if (name === '' || name.length > SOURCE_LIMITS.maxName) problems.push('name')
  if (safeReadingUrl(link.url.trim()) === null) problems.push('url')
  return problems
}

// ---- the whole guide ----------------------------------------------------------------------------

const FENCE = /^\s{0,3}(`{3,}|~{3,})/u
const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/u
const CALLOUT = /^\s{0,3}>\s*\[!([\w-]+)\][+-]?\s*(.*)$/u
const QUOTE = /^\s{0,3}>\s?(.*)$/u

function shortText(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = oneLine(value)
  return text === '' || text.length > max ? undefined : text
}

function tagsOf(value: unknown): string[] {
  const items = Array.isArray(value) ? (value as unknown[]) : [value]
  const tags: string[] = []
  for (const item of items) {
    if (typeof item !== 'string') continue
    for (const part of item.split(/[,]+/u)) {
      const tag = oneLine(part.replace(/^#+/u, '')).toLowerCase()
      if (tag !== '' && tag.length <= 60 && !tags.includes(tag)) tags.push(tag)
      if (tags.length >= SOURCE_LIMITS.maxTags) return tags
    }
  }
  return tags
}

function isIcon(value: unknown): value is SourceIcon {
  return typeof value === 'string' && (SOURCE_ICONS as readonly string[]).includes(value)
}

/**
 * The guide `text` holds; null when it is not one (its frontmatter does not say `type: sources`,
 * or cannot be read). Never throws: whatever is not understood is left out.
 */
export function parseSourceGuide(text: string, fallbackTitle: string): SourceGuide | null {
  const { frontmatterRaw, body } = splitFrontmatter(text)
  const fields = frontmatterFields(frontmatterRaw)
  if ('problem' in fields || ownField(fields.data, 'type') !== SOURCES_TYPE) return null
  const data = fields.data

  const guide: SourceGuide = {
    title: shortText(ownField(data, 'title'), SOURCE_LIMITS.maxTitle) ?? fallbackTitle,
    tags: tagsOf(ownField(data, 'tags')),
    about: '',
    start: null,
    sections: [],
    problems: [],
  }
  const id = shortText(ownField(data, 'id'), 128)
  if (id !== undefined) guide.id = id
  const icon = ownField(data, 'icon')
  if (isIcon(icon)) guide.icon = icon
  const group = shortText(ownField(data, 'group'), SOURCE_LIMITS.maxGroup)
  if (group !== undefined) guide.group = group
  const order = ownField(data, 'order')
  if (typeof order === 'number' && Number.isFinite(order)) guide.order = order

  const offset = frontmatterRaw === null ? 0 : frontmatterRaw.split('\n').length - 1
  const lines = body.split('\n')
  let fence: string | null = null
  /** Whether a heading or a link came: the intro (about, start) is over. */
  let pastIntro = false
  let aboutDone = false
  const about: string[] = []
  let untitled: SourceSection | null = null
  let section: SourceSection | null = null

  for (let at = 0; at < lines.length; at++) {
    const line = (lines[at] ?? '').replace(/\r$/u, '')
    const lineNo = at + offset
    const fenceMark = FENCE.exec(line)
    if (fence !== null) {
      if (
        fenceMark?.[1]?.startsWith(fence.charAt(0)) === true &&
        fenceMark[1].length >= fence.length
      ) {
        fence = null
      }
      continue
    }
    if (fenceMark !== null) {
      fence = fenceMark[1] ?? '```'
      aboutDone = true
      continue
    }

    const heading = HEADING.exec(line)
    if (heading !== null) {
      pastIntro = true
      if ((heading[1] ?? '').length === 2) {
        section = { title: oneLine(heading[2] ?? ''), line: lineNo, links: [] }
        guide.sections.push(section)
      }
      continue
    }

    const read = readLinkLine(line)
    if (read !== null) {
      pastIntro = true
      if (read.kind === 'bad') {
        guide.problems.push({ line: lineNo, message: read.message })
        continue
      }
      const link = { name: read.name, url: read.url, about: read.about, markers: read.markers }
      let into = section
      if (into === null) {
        untitled ??= { title: null, line: null, links: [] }
        into = untitled
      }
      into.links.push({ ...link, line: lineNo })
      continue
    }

    if (pastIntro) continue
    const callout = CALLOUT.exec(line)
    if (callout !== null) {
      aboutDone = true
      const quoted: string[] = []
      let next = at + 1
      for (; next < lines.length; next++) {
        const more = QUOTE.exec((lines[next] ?? '').replace(/\r$/u, ''))
        if (more === null) break
        quoted.push(more[1] ?? '')
      }
      at = next - 1
      if (guide.start === null) {
        const paragraphs = quoted
          .join('\n')
          .split(/\n\s*\n/u)
          .map(oneLine)
          .filter((part) => part !== '')
        guide.start = {
          title: oneLine(callout[2] ?? '') || 'Por onde começar',
          text: paragraphs.join('\n').slice(0, SOURCE_LIMITS.maxStart),
        }
      }
      continue
    }
    if (aboutDone) continue
    if (line.trim() === '') {
      aboutDone = about.length > 0
      continue
    }
    if (QUOTE.test(line) || /^\s{0,3}[-*+]\s/u.test(line)) {
      aboutDone = true
      continue
    }
    about.push(line.trim())
  }

  guide.about = oneLine(about.join(' ')).slice(0, SOURCE_LIMITS.maxGuideAbout)
  if (untitled !== null) guide.sections.unshift(untitled)
  return guide
}

/** Every link of the guide, in file order. */
export function guideLinks(guide: SourceGuide): SourceLink[] {
  return guide.sections.flatMap((section) => section.links).sort((a, b) => a.line - b.line)
}

// ---- writing a new guide ------------------------------------------------------------------------

export interface GuideInput {
  title: string
  about?: string
  icon?: SourceIcon
  group?: string
  tags?: readonly string[]
  order?: number
  start?: { title?: string; text: string } | null
  sections?: readonly {
    title: string | null
    links: readonly Pick<SourceLink, 'name' | 'url' | 'about' | 'markers'>[]
  }[]
}

/** The text of a new guide; what parseSourceGuide reads back as the same guide. */
export function guideText(input: GuideInput, options: { id: string }): string {
  const title = oneLine(input.title).slice(0, SOURCE_LIMITS.maxTitle)
  if (title === '') throw new TypeError('a guide needs a title')
  const tags = tagsOf([...(input.tags ?? [])])
  const group = shortText(input.group, SOURCE_LIMITS.maxGroup)
  const head = [
    DELIMITER,
    `type: ${SOURCES_TYPE}`,
    `id: ${options.id}`,
    `title: ${frontmatterYamlOf(title)}`,
    ...(input.icon === undefined ? [] : [`icon: ${input.icon}`]),
    ...(group === undefined ? [] : [`group: ${frontmatterYamlOf(group)}`]),
    ...(tags.length === 0 ? [] : [`tags: ${frontmatterYamlOf(tags)}`]),
    ...(input.order === undefined ? [] : [`order: ${String(input.order)}`]),
    DELIMITER,
  ]
  const blocks: string[] = []
  const about = oneLine(input.about ?? '')
  if (about !== '') blocks.push(about)
  const start = input.start
  if (start !== null && start !== undefined && oneLine(start.text) !== '') {
    const paragraphs = start.text
      .split('\n')
      .map(oneLine)
      .filter((part) => part !== '')
    blocks.push(
      [
        `> [!tip] ${oneLine(start.title ?? '') || 'Por onde começar'}`,
        ...paragraphs.flatMap((part, index) => (index === 0 ? [`> ${part}`] : ['>', `> ${part}`])),
      ].join('\n'),
    )
  }
  for (const section of input.sections ?? []) {
    const lines = section.links.map(linkLine)
    const heading = section.title === null ? null : oneLine(section.title)
    if (heading === null || heading === '') {
      if (lines.length > 0) blocks.push(lines.join('\n'))
    } else {
      blocks.push([`## ${heading}`, ...lines].join('\n'))
    }
  }
  return `${head.join('\n')}\n${blocks.length === 0 ? '' : `${blocks.join('\n\n')}\n`}`
}

// ---- edits --------------------------------------------------------------------------------------

/** A link as the app found it: where it was and what it said, to find it again in a newer text. */
export interface LinkRef {
  line: number
  url: string
  name: string
}

export class SourceEditError extends Error {
  constructor(readonly reason: 'gone' | 'refused' | 'not-a-guide') {
    super(`the guide could not be edited: ${reason}`)
    this.name = 'SourceEditError'
  }
}

function lineBreakOf(text: string): string {
  return text.includes('\r\n') ? '\r\n' : '\n'
}

function splitLines(text: string): { lines: string[]; eol: string } {
  const eol = lineBreakOf(text)
  return { lines: text.split(/\r?\n/u), eol }
}

/** The guide `text` holds, or SourceEditError('not-a-guide'). */
function guideOf(text: string): SourceGuide {
  const guide = parseSourceGuide(text, '')
  if (guide === null) throw new SourceEditError('not-a-guide')
  return guide
}

/** The line of the link `ref` in `guide`: at its line when it is still there, else by url and name. */
function locate(guide: SourceGuide, ref: LinkRef): SourceLink {
  const links = guideLinks(guide)
  const same = (link: SourceLink) => link.url === ref.url && link.name === ref.name
  const found = links.find((link) => link.line === ref.line && same(link)) ?? links.find(same)
  if (found === undefined) throw new SourceEditError('gone')
  return found
}

/** The section a new link goes to: its title (null: the one without a title). */
function sectionNamed(guide: SourceGuide, title: string | null): SourceSection | undefined {
  return guide.sections.find((each) => each.title === title)
}

function isBlank(line: string | undefined): boolean {
  return line === undefined || line.trim() === ''
}

/** `lines` with `insert` at `at`, a blank line kept between it and a paragraph or heading. */
function insertBlock(lines: readonly string[], at: number, insert: string[]): string[] {
  let where = at
  // At the very end of a text that ends with a line break: before that last, empty, line.
  if (where >= lines.length && lines.length > 0 && lines.at(-1) === '') where = lines.length - 1
  const before = lines.slice(0, where)
  const after = lines.slice(where)
  const gapBefore = before.length > 0 && !isBlank(before.at(-1)) ? [''] : []
  const gapAfter = after.length > 0 && !isBlank(after[0]) ? [''] : []
  return [...before, ...gapBefore, ...insert, ...gapAfter, ...after]
}

/** `text` with `link` added at the end of `section` (a new section at the end when there is none). */
export function addLink(
  text: string,
  link: Pick<SourceLink, 'name' | 'url' | 'about' | 'markers'>,
  section: string | null,
): string {
  const guide = guideOf(text)
  const { lines, eol } = splitLines(text)
  const title = section === null ? null : oneLine(section) || null
  const written = linkLine(link)
  const target = sectionNamed(guide, title)
  const last = target?.links.at(-1)
  if (last !== undefined) {
    return [...lines.slice(0, last.line + 1), written, ...lines.slice(last.line + 1)].join(eol)
  }
  if (target?.line !== null && target?.line !== undefined) {
    const at = target.line + 1
    return [...lines.slice(0, at), written, ...lines.slice(at)].join(eol)
  }
  if (title === null) {
    // The first link without a section: before the first heading or link of the body.
    const first = Math.min(
      ...guide.sections.map((each) => each.line ?? each.links[0]?.line ?? Number.POSITIVE_INFINITY),
    )
    return insertBlock(lines, Number.isFinite(first) ? first : lines.length, [written]).join(eol)
  }
  return insertBlock(lines, lines.length, [`## ${title}`, written]).join(eol)
}

/** `text` with the link `ref` changed to `link`, moved to `section` when it is another one. */
export function updateLink(
  text: string,
  ref: LinkRef,
  link: Pick<SourceLink, 'name' | 'url' | 'about' | 'markers'>,
  section?: string | null,
): string {
  const guide = guideOf(text)
  const found = locate(guide, ref)
  const current = guide.sections.find((each) => each.links.includes(found))
  const target = section === undefined ? (current?.title ?? null) : section
  if (target !== (current?.title ?? null)) {
    return addLink(removeLink(text, ref), link, target)
  }
  const { lines, eol } = splitLines(text)
  lines[found.line] = linkLine(link)
  return lines.join(eol)
}

/** `text` without the link `ref`'s line. */
export function removeLink(text: string, ref: LinkRef): string {
  const found = locate(guideOf(text), ref)
  const { lines, eol } = splitLines(text)
  lines.splice(found.line, 1)
  return lines.join(eol)
}

/** `text` with the link `ref` swapped with the one before (-1) or after (1) it in its section. */
export function moveLink(text: string, ref: LinkRef, by: -1 | 1): string {
  const guide = guideOf(text)
  const found = locate(guide, ref)
  const section = guide.sections.find((each) => each.links.includes(found))
  const links = section?.links ?? []
  const other = links[links.indexOf(found) + by]
  if (other === undefined) return text
  const { lines, eol } = splitLines(text)
  const mine = lines[found.line] ?? ''
  lines[found.line] = lines[other.line] ?? ''
  lines[other.line] = mine
  return lines.join(eol)
}

export interface GuideMeta {
  title: string
  about: string
  icon: SourceIcon | null
  tags: readonly string[]
  /** The group to write; null takes it away; absent leaves the file's own as it is. */
  group?: string | null
}

/**
 * `text` with the guide's title, icon, tags, group (when asked) and first paragraph changed,
 * nothing else.
 */
export function updateGuideMeta(text: string, meta: GuideMeta): string {
  const title = oneLine(meta.title).slice(0, SOURCE_LIMITS.maxTitle)
  if (title === '') throw new TypeError('a guide needs a title')
  let next = text
  const edits: [string, string | null][] = [
    ['title', frontmatterYamlOf(title)],
    ['icon', meta.icon],
    ['tags', meta.tags.length === 0 ? null : frontmatterYamlOf(tagsOf([...meta.tags]))],
  ]
  if (meta.group !== undefined) {
    const group = meta.group === null ? undefined : shortText(meta.group, SOURCE_LIMITS.maxGroup)
    edits.push(['group', group === undefined ? null : frontmatterYamlOf(group)])
  }
  for (const [key, value] of edits) {
    const result = setFrontmatterYaml(next, key, value)
    if (!result.ok) throw new SourceEditError('refused')
    next = result.text
  }
  return withAbout(next, oneLine(meta.about).slice(0, SOURCE_LIMITS.maxGuideAbout))
}

/** `text` with the first paragraph of its body (the guide's `about`) set to `about`. */
function withAbout(text: string, about: string): string {
  const { frontmatterRaw, body } = splitFrontmatter(text)
  const eol = lineBreakOf(text)
  const lines = body.split(/\r?\n/u)
  let start = 0
  while (start < lines.length && isBlank(lines[start])) start++
  const first = lines[start] ?? ''
  const isParagraph =
    start < lines.length &&
    !HEADING.test(first) &&
    !QUOTE.test(first) &&
    !FENCE.test(first) &&
    !/^\s{0,3}[-*+]\s/u.test(first)
  let end = start
  if (isParagraph) {
    while (end < lines.length && !isBlank(lines[end]) && !HEADING.test(lines[end] ?? '')) end++
  }
  if (!isParagraph && about === '') return text
  const rest = lines.slice(isParagraph ? end : start)
  const next =
    about === ''
      ? rest.slice(isBlank(rest[0]) && rest.length > 1 ? 1 : 0)
      : insertBlock(rest.length === 0 ? [''] : rest, 0, [about])
  return joinFrontmatter(frontmatterRaw, next.join(eol))
}

/** The name a guide's file gets from its title, and back: `fontes/<name>.md`. */
export function guideNameOf(path: VaultPath): string {
  const name = path.slice(path.lastIndexOf('/') + 1)
  return name.replace(/\.md$/iu, '')
}
