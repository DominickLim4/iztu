import { PenTool } from 'lucide-react'
import { defineModule, go, type AnyModule } from '@/kernel'
import { DRAWING_EXTENSION } from '@/vault'
import { announceCreateFailed, createDrawing, previewDrawing } from './bridge'
import { drawingsLabels as text } from './labels'
import {
  DRAWINGS_ID,
  DRAWINGS_SLUG,
  drawingName,
  formatDrawing,
  parseDrawing,
  type DrawingLocation,
} from './places'
import { DrawingsProvider } from './provider'

// Desenhos (Excalidraw drawings, `.excalidraw` files in any folder of the vault) as the app sees it
// before its screens are loaded: the kind of file it owns, where a drawing lives in the address bar,
// its command and its item in "Novo", and the provider that holds the open vault's drawings. It has
// no place in the navigation: its files are listed among the notes, so its area is Notas. The screen
// comes on demand from ./index (the part the offline download names), with Excalidraw later still.
// This file stays light: it never imports ./index, the screens nor ./strings.
//
// A drawing is a recent entry of nothing (as before it moved): no `recentKey`. Only one pane shows a
// drawing (one editor for each): `single`. Its screen draws the pane's header.

export { DRAWINGS_ID, type DrawingLocation } from './places'

export const drawingsModule: AnyModule = defineModule<DrawingLocation>({
  id: DRAWINGS_ID,
  label: text.name,
  route: {
    location: {
      slug: DRAWINGS_SLUG,
      parse: parseDrawing,
      format: formatDrawing,
      recentKey: () => null,
      startsTour: () => false,
      title: (location) => (location === null ? null : drawingName(location)),
      single: (location) => location !== null,
      fileOf: (location) => location,
    },
    load: () => import('./index').then((loaded) => ({ Screen: loaded.DrawingRoute })),
    texts: { loading: text.loading, loadFailed: text.loadFailed },
    ownsHeader: () => true,
  },
  provider: { Provider: DrawingsProvider },
  commands: [
    {
      id: 'drawings.new',
      title: text.newDrawing,
      group: 'notes',
      area: true,
      keywords: text.keywords,
      run: async () => {
        try {
          go({ name: 'file', path: await createDrawing(null) })
        } catch {
          announceCreateFailed()
        }
      },
    },
  ],
  create: [
    {
      command: 'drawings.new',
      label: text.kind,
      section: 0,
      order: 50,
      icon: PenTool,
      thing: text.thing,
    },
  ],
  files: [
    {
      extension: DRAWING_EXTENSION,
      label: text.kind,
      icon: PenTool,
      open: (path) => path,
      create: { here: text.newHere, failed: text.createFailed, make: createDrawing },
      preview: previewDrawing,
      subject: 'drawing',
    },
  ],
})
