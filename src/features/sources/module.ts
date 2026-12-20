import { LibraryBig } from 'lucide-react'
import { defineModule, focusedPlace, go, type AnyModule } from '@/kernel'
import { sourcesLabels as text } from './labels'
import {
  SOURCES_FOLDER,
  SOURCES_HOME,
  SOURCES_ID,
  SOURCES_SLUG,
  formatSourcesPlace,
  parseSourcesPlace,
  sourcesOfPath,
  type SourcesLocation,
} from './places'
import { askSources } from './requests'

// Fontes (a repository of links to other websites, one Markdown guide per category in fontes/) as
// the app sees it before its screens are loaded: where it lives in the address bar, its place in
// Biblioteca (where Cursos was) and in the opening, its commands, its items in "Novo", its guide
// and its folder. The screens, the guide reader and the ready-made guides come on demand from
// ./route. This file stays light: it never imports ./route, the screens, ./strings nor the vault's
// guide format.

export { SOURCES_ID, type SourcesLocation } from './places'

/** Goes to Fontes unless the focused pane already shows it (a guide stays on screen). */
function toSources(): void {
  const place = focusedPlace()
  if (place?.name === 'module' && place.module === SOURCES_ID) return
  go({ name: 'module', module: SOURCES_ID })
}

export const sourcesModule: AnyModule = defineModule<SourcesLocation>({
  id: SOURCES_ID,
  label: text.name,
  route: {
    location: {
      slug: SOURCES_SLUG,
      parse: parseSourcesPlace,
      format: formatSourcesPlace,
      recentKey: (location) => (location.guide === null ? null : `references:${location.guide}`),
      startsTour: (location) => location.guide === null,
      title: (location) => location.guide,
      ofPath: sourcesOfPath,
    },
    load: () => import('./route').then((loaded) => ({ Screen: loaded.SourcesRoute })),
    texts: { loading: text.loading, loadFailed: text.loadFailed },
  },
  nav: {
    group: 'library',
    order: 20,
    icon: LibraryBig,
    opening: { order: 20, text: text.opening },
  },
  folders: [SOURCES_FOLDER],
  commands: [
    {
      id: 'nav.references',
      title: text.goSources,
      group: 'navigation',
      area: true,
      keywords: text.keywords.nav,
      run: () => {
        go({ name: 'module', module: SOURCES_ID })
      },
    },
    {
      id: 'references.addLink',
      title: text.addLink,
      area: true,
      keywords: text.keywords.addLink,
      run: (context) => {
        askSources({ kind: 'link', guide: context.here()?.guide ?? null })
        toSources()
      },
    },
    {
      id: 'references.newGuide',
      title: text.newGuide,
      area: true,
      keywords: text.keywords.newGuide,
      run: () => {
        askSources({ kind: 'guide' })
        toSources()
      },
    },
    {
      id: 'references.acervos',
      title: text.acervos,
      area: true,
      keywords: text.keywords.acervos,
      run: () => {
        askSources({ kind: 'acervos' })
        go({ name: 'module', module: SOURCES_ID, path: formatSourcesPlace(SOURCES_HOME).path })
      },
    },
  ],
  create: [
    {
      command: 'references.addLink',
      label: text.linkItem,
      section: 0,
      order: 45,
      thing: text.linkThing,
    },
    { command: 'references.newGuide', label: text.guideItem, section: 1, order: 40 },
  ],
  tour: {
    steps: [
      { ...text.tour.acervos, target: 'sources-acervos' },
      // Only when there are cards to point at: on an empty page it would point at nothing.
      { ...text.tour.guides, target: 'sources-guides', optional: true },
      { ...text.tour.add, target: 'sources-add' },
      { ...text.tour.file, target: null },
    ],
  },
})
