import type { Place } from '@/kernel'
import type { HistoryItem } from '@/vault'

// Where an item of Perfil's history opens: its note, problem, course, pack or post, as the place
// the area that keeps it shows it. Loaded with the screen.

export function historyPlace(item: HistoryItem): Place | null {
  const path = item.path
  if (path === undefined) return null
  switch (item.kind) {
    case 'problem':
      // Its workspace, when the path is a problem's statement; otherwise the file.
      return { name: 'item', path }
    case 'course': {
      const dir = path.endsWith('.md') ? path.slice(0, path.lastIndexOf('/')) : path
      return { name: 'course', course: dir }
    }
    case 'deck':
      // Its page: what the area keeping flashcards/ shows of the pack's deck.md.
      return { name: 'item', path: `${path}/deck.md` }
    case 'post':
      // Shown by the area that keeps blog/, as it shows a post.
      return { name: 'item', path }
    case 'card':
      // A card of a pack, on the pack's page; a card written in a note, in the note.
      return path.toLowerCase().endsWith('/deck.md')
        ? { name: 'item', path }
        : { name: 'file', path }
    default:
      return { name: 'file', path }
  }
}
