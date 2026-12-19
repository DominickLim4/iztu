// Which guides of Fontes a roadmap shows under "Onde estudar": matched by words, never written
// anywhere. A guide's terms are its title and its tags; a roadmap's, its title, its tags and its
// category. Both are compared folded (no accents, lower case, '-' and '_' as spaces) and as whole
// words: a guide matches strongly when one of its terms is in the roadmap's title or tags (or one
// of the roadmap's tags is the guide's title), and weakly when its terms only meet the roadmap's
// category. The strong ones come first; the weak ones only when no guide matched strongly, so a
// roadmap about Next.js does not list every frontend guide. Light: pure, no I/O.

export interface MatchableGuide {
  title: string
  tags: readonly string[]
}

export interface MatchableRoadmap {
  title: string
  tags: readonly string[]
  category?: string | null
}

/** Folded: no accents, lower case, punctuation but '.', '+' and '#' as spaces, spaces single. */
export function foldTerm(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}.+#]+/gu, ' ')
    .replace(/(^|\s)\.+|\.+(?=\s|$)/gu, '$1')
    .trim()
    .replace(/\s+/gu, ' ')
}

/** Whether the folded `term` appears in the folded `text` as whole words. */
function containsTerm(text: string, term: string): boolean {
  if (term === '' || text === '') return false
  return ` ${text} `.includes(` ${term} `)
}

function termsOf(guide: MatchableGuide): string[] {
  return [...new Set([guide.title, ...guide.tags].map(foldTerm).filter((term) => term.length >= 2))]
}

/**
 * How well `guide` matches `roadmap`: 2 strong, 1 weak (by its category only), 0 none; and the
 * length of the longest term that matched, so the most specific guide comes first ("React Native"
 * before "React" on a roadmap about React Native).
 */
export function matchScore(
  guide: MatchableGuide,
  roadmap: MatchableRoadmap,
): { score: 0 | 1 | 2; weight: number } {
  const terms = termsOf(guide)
  const title = foldTerm(roadmap.title)
  const tags = roadmap.tags.map(foldTerm)
  const guideTitle = foldTerm(guide.title)
  const strong = terms.filter((term) => containsTerm(title, term) || tags.includes(term))
  const byTag = tags.filter((tag) => tag.length >= 2 && containsTerm(guideTitle, tag))
  const matched = [...strong, ...byTag]
  if (matched.length > 0) {
    return { score: 2, weight: Math.max(...matched.map((term) => term.length)) }
  }
  const category = foldTerm(roadmap.category ?? '')
  const weak = terms.filter((term) => term === category || containsTerm(category, term))
  if (category !== '' && weak.length > 0) {
    return { score: 1, weight: Math.max(...weak.map((term) => term.length)) }
  }
  return { score: 0, weight: 0 }
}

/** The guides to show for `roadmap`, the most specific first, else in their own order. */
export function relatedGuides<G extends MatchableGuide>(
  guides: readonly G[],
  roadmap: MatchableRoadmap,
  limit = 6,
): G[] {
  const scored = guides.map((guide, index) => ({ guide, index, ...matchScore(guide, roadmap) }))
  const strong = scored.filter((each) => each.score === 2)
  const chosen = strong.length > 0 ? strong : scored.filter((each) => each.score === 1)
  return chosen
    .sort((a, b) => b.weight - a.weight || a.index - b.index)
    .slice(0, limit)
    .map((each) => each.guide)
}
