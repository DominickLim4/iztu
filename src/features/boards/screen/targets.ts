import type { VaultPath } from '@/platform/types'
import { normalizePath } from '@/vault'

// Where a board's link and file objects lead. The board's file is untrusted input (another
// device, Obsidian, anything that wrote it), so its addresses are checked before anything opens:
// a link opens only an address of the web (http, https), as the notes' links do; a file object
// only a file of the vault, by a path inside it, never in a hidden folder (the app's own,
// `.studydom`, or another program's).

/** The address a link object opens, or null when it is not an http or https address. */
export function webAddress(url: string): string | null {
  const trimmed = url.trim()
  if (!/^https?:\/\//iu.test(trimmed)) return null
  try {
    const parsed = new URL(trimmed)
    if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.hostname === '') {
      return null
    }
    return parsed.href
  } catch {
    return null
  }
}

/** The vault path a file object opens, normalized; null when it is not a file of the vault. */
export function fileTarget(file: string): VaultPath | null {
  const trimmed = file.trim().replace(/^\/+/u, '')
  if (trimmed === '') return null
  let path: VaultPath
  try {
    path = normalizePath(trimmed)
  } catch {
    return null
  }
  if (path === '' || path.split('/').some((name) => name.startsWith('.'))) return null
  return path
}

/** A link written in a text object: to a note of the vault, or to the web. */
export type TextLink =
  { kind: 'note'; target: string; label: string } | { kind: 'web'; href: string; label: string }

/** The most links a text object offers to open from the keyboard. */
export const MAX_TEXT_LINKS = 8

const WIKI = /(!?)\[\[([^\]\n]+?)\]\]/gu
const MARKDOWN = /\[([^\]\n]*)\]\(([^)\s]+)\)/gu
const BARE = /https?:\/\/[^\s<>()[\]]+/giu

/**
 * The links of a text object, in the order they are written, each once: `[[note]]` (with its
 * alias as its label; an embed `![[…]]` is not a link), `[label](address)` and bare addresses of
 * the web. Only what opens is kept (web addresses that are http or https).
 */
export function textLinks(text: string): TextLink[] {
  const found: { at: number; link: TextLink }[] = []
  for (const match of text.matchAll(WIKI)) {
    if (match[1] === '!') continue
    const inner = match[2] ?? ''
    const bar = inner.indexOf('|')
    const name = (bar === -1 ? inner : inner.slice(0, bar)).split('#')[0]?.trim() ?? ''
    if (name === '') continue
    const alias = bar === -1 ? '' : inner.slice(bar + 1).trim()
    found.push({
      at: match.index,
      link: { kind: 'note', target: name, label: alias === '' ? name : alias },
    })
  }
  const covered: [number, number][] = []
  for (const match of text.matchAll(MARKDOWN)) {
    covered.push([match.index, match.index + match[0].length])
    const href = webAddress(match[2] ?? '')
    if (href === null) continue
    const label = (match[1] ?? '').trim()
    found.push({ at: match.index, link: { kind: 'web', href, label: label === '' ? href : label } })
  }
  for (const match of text.matchAll(BARE)) {
    if (covered.some(([start, end]) => match.index >= start && match.index < end)) continue
    const raw = match[0].replace(/[.,;:!?]+$/u, '')
    const href = webAddress(raw)
    if (href !== null) found.push({ at: match.index, link: { kind: 'web', href, label: raw } })
  }
  found.sort((a, b) => a.at - b.at)
  const seen = new Set<string>()
  const out: TextLink[] = []
  for (const { link } of found) {
    const key = link.kind === 'note' ? `note:${link.target}` : `web:${link.href}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(link)
    if (out.length === MAX_TEXT_LINKS) break
  }
  return out
}
