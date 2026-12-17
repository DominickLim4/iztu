import { defineModule, go, type AnyModule } from '@/kernel'
import { pluginNames } from './boot'
import { PLUGINS_ID, PLUGINS_SECTION } from './ids'
import { pluginsLabels as text } from './labels'
import { PluginsProvider } from './provider'

// Plugins as the app sees it before any of its code loads: a section of Configurações, a row in
// Sobre for the isolation self-test, a plugin's panel as a place ('#/plugins/<id>', opened from the
// palette, never from the navigation) and a light provider that starts the plugins that are on,
// once the app is idle. The host, the list and the panel load on demand.

/** The panel of a plugin, by its id; null for none. */
export interface PluginsLocation {
  id: string | null
}

const ID = /^[a-z][a-z0-9-]{1,39}$/u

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
      parse: (path) => ({ id: path[0] !== undefined && ID.test(path[0]) ? path[0] : null }),
      format: (location) => ({ path: location.id === null ? [] : [location.id], query: '' }),
      recentKey: () => null,
      startsTour: () => false,
      title: (location) =>
        location.id === null ? null : (pluginNames.get(location.id) ?? location.id),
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
