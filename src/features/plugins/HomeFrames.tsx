import { Puzzle } from 'lucide-react'
import { useId, useSyncExternalStore } from 'react'
import { PanelTree } from './PanelTree'
import type { HomeView, PluginRuntime } from './runtime'
import { pluginStrings as text } from './strings'
import './plugins.css'

// What the running plugins show on Início (`iztu.home.show`): one panel each, in Início's own
// panel look, named by the plugin and marked "Plugin", so nothing a plugin draws passes for a block
// of the app. Drawn from the checked tree, as the panel is; its buttons reach the plugin as actions
// from 'home'. A plugin that stops takes its panel with it.

function HomeFrame({ home, runtime }: { home: HomeView; runtime: PluginRuntime }) {
  const nameId = useId()
  return (
    <section className="ui-panel plg-home" aria-labelledby={nameId}>
      <header className="ui-panel-header">
        <h2 id={nameId} className="ui-panel-title plg-home-name">
          {home.name}
        </h2>
        <span className="plg-home-tag">
          <Puzzle aria-hidden="true" />
          {text.panel.tag}
        </span>
      </header>
      <PanelTree
        tree={home.tree}
        notesRead={home.notesRead}
        headingOffset={1}
        onAction={(action, values) => {
          runtime.action(home.id, action, values, 'home')
        }}
      />
    </section>
  )
}

export function PluginHomeFrames({ runtime }: { runtime: PluginRuntime }) {
  const homes = useSyncExternalStore(runtime.subscribePanels, runtime.homes, runtime.homes)
  if (homes.length === 0) return null
  return (
    <div className="plg-homes">
      {homes.map((home) => (
        <HomeFrame key={home.id} home={home} runtime={runtime} />
      ))}
    </div>
  )
}
