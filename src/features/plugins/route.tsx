import { Puzzle } from 'lucide-react'
import type { ScreenProps } from '@/kernel'
import { go } from '@/kernel'
import { Button, EmptyState, Spinner } from '@/ui'
import { PluginEditor } from './editor'
import { PLUGINS_SECTION } from './ids'
import type { PluginsLocation } from './module'
import { PanelTree } from './PanelTree'
import type { PluginRuntime } from './runtime'
import { pluginStrings as text } from './strings'
import { usePanelTree, useRuntime, useRuntimeSnapshot } from './use-runtime'
import './plugins.css'

// A plugin's panel ('#/plugins/<id>'), opened from the palette in a pane like any area's screen,
// and its code in the app's editor ('#/plugins/<id>/codigo', ./editor).
// Everything the plugin draws sits inside a frame that names it (plan decision 8): a plugin never
// draws a screen that could pass for one of the app's, and its panel never fills the window.

export function PluginPanelRoute({ location, headingRef }: ScreenProps<PluginsLocation>) {
  const load = useRuntime()
  if (load.status === 'loading') {
    return (
      <div className="plg-panel-screen">
        <Spinner size={16} />
      </div>
    )
  }
  if (load.status === 'failed') {
    return (
      <div className="plg-panel-screen">
        <h1 ref={headingRef} tabIndex={-1} className="plg-screen-title">
          {text.panel.noneTitle}
        </h1>
        <EmptyState>{text.readFailed}</EmptyState>
      </div>
    )
  }
  return (
    <Panel
      runtime={load.runtime}
      id={location.id}
      code={location.code === true}
      headingRef={headingRef}
    />
  )
}

function ToSettings() {
  return (
    <Button
      variant="secondary"
      onClick={() => {
        go({ name: 'settings', section: PLUGINS_SECTION })
      }}
    >
      {text.panel.toSettings}
    </Button>
  )
}

function Panel({
  runtime,
  id,
  code,
  headingRef,
}: {
  runtime: PluginRuntime
  id: string | null
  code: boolean
  headingRef: ScreenProps<PluginsLocation>['headingRef']
}) {
  const snapshot = useRuntimeSnapshot(runtime)
  const tree = usePanelTree(runtime, id)
  const plugin = snapshot.plugins.find((found) => found.id === id) ?? null
  const manifest = plugin?.pkg.ok === true ? plugin.pkg.manifest : null

  // The code of any plugin of the vault, even one whose package breaks a rule (to fix it).
  if (code && plugin !== null) {
    return (
      <PluginEditor key={plugin.id} runtime={runtime} plugin={plugin} headingRef={headingRef} />
    )
  }

  if (plugin === null || manifest === null) {
    return (
      <div className="plg-panel-screen">
        <h1 ref={headingRef} tabIndex={-1} className="plg-screen-title">
          {text.panel.noneTitle}
        </h1>
        {snapshot.loading ? (
          <Spinner size={16} />
        ) : (
          <EmptyState action={<ToSettings />}>{text.panel.noneText}</EmptyState>
        )}
      </div>
    )
  }

  return (
    <div className="plg-panel-screen">
      <section className="plg-frame" aria-label={text.panel.frameLabel(manifest.name)}>
        <header className="plg-frame-head">
          <span className="plg-frame-tag">
            <Puzzle aria-hidden="true" />
            {text.panel.tag}
          </span>
          <h1 ref={headingRef} tabIndex={-1} className="plg-frame-name">
            {manifest.name}
          </h1>
          <span className="plg-frame-version ui-num">{text.version(manifest.version)}</span>
        </header>
        <div className="plg-frame-body">
          {plugin.state !== 'running' ? (
            <EmptyState action={<ToSettings />}>
              <strong>{text.panel.notRunningTitle(manifest.name)}.</strong>{' '}
              {plugin.reason ?? text.panel.notRunningText}
            </EmptyState>
          ) : tree === null ? (
            <EmptyState>
              <strong>{text.panel.waitingTitle}.</strong> {text.panel.waitingText}
            </EmptyState>
          ) : (
            <PanelTree
              tree={tree}
              notesRead={manifest.permissions.notesRead ?? []}
              onAction={(action, values) => {
                runtime.action(plugin.id, action, values, 'panel')
              }}
            />
          )}
        </div>
      </section>
    </div>
  )
}
