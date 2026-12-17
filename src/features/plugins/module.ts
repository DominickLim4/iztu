import { contribute, defineModule, go, liveFencedBlockSlot, type AnyModule } from '@/kernel'
import { pluginNames } from './boot'
import { PLUGINS_ID, PLUGINS_SECTION } from './ids'
import { pluginsLabels as text } from './labels'
import { pluginBlocks } from './live-blocks'
import { PluginsProvider } from './provider'

// Plugins as the app sees it before any of its code loads: a section of Configurações, a row in
// Sobre for the isolation self-test, a plugin's panel as a place ('#/plugins/<id>', opened from the
// palette, never from the navigation) and its code in the app's editor ('#/plugins/<id>/codigo'),
// a block on Início with what the running plugins show there, the fenced blocks they draw in notes
// (the kernel's live blocks), and a light provider that starts the plugins that are on, once the
// app is idle. The host, the list, the panel, the editor and what draws blocks load on demand.

/** The panel of a plugin, by its id, or its code (`code`); null for none. */
export interface PluginsLocation {
  id: string | null
  code?: boolean
}

const ID = /^[a-z][a-z0-9-]{1,39}$/u
/** The editor's segment after a plugin's id. */
const CODE = 'codigo'

const rows = {
  list: () => import('./settings-rows').then((loaded) => ({ Row: loaded.PluginListRow })),
  device: () => import('./settings-rows').then((loaded) => ({ Row: loaded.PluginDeviceRow })),
  isolation: () => import('./settings-rows').then((loaded) => ({ Row: loaded.PluginIsolationRow })),
}

export const pluginsModule: AnyModule = defineModule<PluginsLocation>({
  id: PLUGINS_ID,
  label: text.name,
  provider: { Provider: PluginsProvider },
  route: {
    location: {
      parse: (path) => {
        const id = path[0] !== undefined && ID.test(path[0]) ? path[0] : null
        return id !== null && path[1] === CODE ? { id, code: true } : { id }
      },
      format: (location) => ({
        path:
          location.id === null ? [] : location.code === true ? [location.id, CODE] : [location.id],
        query: '',
      }),
      recentKey: () => null,
      startsTour: () => false,
      title: (location) => {
        if (location.id === null) return null
        const name = pluginNames.get(location.id) ?? location.id
        return location.code === true ? text.codeTitle(name) : name
      },
    },
    load: () => import('./route').then((loaded) => ({ Screen: loaded.PluginPanelRoute })),
    texts: { loading: text.loading, loadFailed: text.loadFailed },
  },
  commands: [
    {
      id: 'plugins.manage',
      title: text.manage,
      keywords: ['plugin', 'extensão', 'configurações'],
      run: () => {
        go({ name: 'settings', section: PLUGINS_SECTION })
      },
    },
  ],
  home: [
    {
      id: PLUGINS_ID,
      label: text.home.label,
      description: text.home.description,
      // Last, after "Fechar o dia" (60).
      order: 70,
      // Each plugin's panel names it; with none running, nothing is drawn.
      bare: true,
      load: () => import('./home-block').then((loaded) => ({ Block: loaded.PluginsHomeBlock })),
    },
  ],
  slots: [contribute(liveFencedBlockSlot, PLUGINS_ID, pluginBlocks)],
  // Between Dados (40) and Sobre (50).
  settingsSections: [
    {
      id: PLUGINS_SECTION,
      label: text.section.label,
      lead: text.section.lead,
      order: 45,
      tour: text.section.tour,
    },
  ],
  settings: [
    {
      id: 'list',
      section: PLUGINS_SECTION,
      order: 10,
      title: text.rows.listTitle,
      text: text.rows.listText,
      load: rows.list,
    },
    {
      id: 'device',
      section: PLUGINS_SECTION,
      order: 20,
      title: text.rows.deviceTitle,
      text: text.rows.deviceText,
      load: rows.device,
    },
    {
      // Right after Diagnóstico do aparelho (30): shown even with no plugin installed.
      id: 'isolation',
      section: 'sobre',
      order: 40,
      title: text.rows.isolationTitle,
      text: text.rows.isolationText,
      load: rows.isolation,
    },
  ],
})
