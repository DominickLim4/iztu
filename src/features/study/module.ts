import { contribute, defineModule, go, shellSlot, type AnyModule } from '@/kernel'
import { StudyNowBlock } from './home-block'
import { STUDY_ID, STUDY_NOW_BLOCK, STUDY_SLUG, studyLabels as text } from './labels'
import { formatStudy, parseStudy, studyPlace, type StudyLocation } from './places'
import { StudyStripPiece } from './strip-piece'

// Estudar agora (a guided session over what the vault already has: the reviews due, a problem, the
// next lesson) as the app sees it before its code is loaded: its address, the area it belongs to
// (Início: it has no place of its own in the navigation), its command in the palette, its strip
// over the panes while a session goes on, and its button on Início. Its screen and the strip's
// code come on demand (./wiring). It reaches Revisão and the focus timer only by their services.
// This file stays light: it never imports ./index, ./wiring, the session's rules nor ./strings.

export { STUDY_ID, studySessionKey } from './labels'

export const studyModule: AnyModule = defineModule<StudyLocation>({
  id: STUDY_ID,
  label: text.name,
  parent: 'home',
  route: {
    location: { slug: STUDY_SLUG, parse: parseStudy, format: formatStudy },
    load: () => import('./wiring').then((loaded) => ({ Screen: loaded.StudyRoute })),
    texts: { loading: text.loading, loadFailed: text.loadFailed },
  },
  commands: [
    {
      id: 'nav.study',
      title: text.name,
      keywords: text.keywords['nav.study'],
      run: () => {
        go(studyPlace)
      },
    },
  ],
  home: [
    {
      // Início's own block until it moved here: arrangements saved before keep it by this id.
      id: STUDY_NOW_BLOCK,
      label: text.block.name,
      description: text.block.description,
      // First, before the first steps (20), where it has always been.
      order: 10,
      bare: true,
      // Drawn at once: the block is a button and a line, carried by the first load.
      load: () => Promise.resolve({ Block: StudyNowBlock }),
    },
  ],
  slots: [
    // Over the panes, under the strip of the Atenção mode, as before.
    contribute(shellSlot, STUDY_ID, { place: 'strip', order: 10, Piece: StudyStripPiece }),
  ],
})
