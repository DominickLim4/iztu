import { Target } from 'lucide-react'
import { useModuleHost } from '@/kernel'
import { Tooltip } from '@/ui'
import { attentionLabels as text } from './labels'
import { useAttentionMode } from './mode'

// What the attention mode draws in the shell: its button in the top bar (between Foco, at 10, and
// the player, at 30; only when Configurações shows it) and the strip at the top of the sheet while
// the mode is on (the time bar, the next step and the prompts), before the other strips.

/** "Atenção" in the top bar; only when shown in Configurações. */
export function AttentionTopBarPiece({ className }: { className?: string }) {
  const { prefs, toggle } = useAttentionMode()
  if (!prefs.shown) return null
  return (
    <div
      className={[className, 'app-module-attention'].filter(Boolean).join(' ')}
      data-on={prefs.on || undefined}
    >
      <Tooltip content={prefs.on ? text.onTip : text.offTip}>
        <button
          type="button"
          className="app-attention-trigger"
          aria-pressed={prefs.on}
          onClick={toggle}
        >
          <Target aria-hidden="true" />
          <span className="app-attention-label">{text.name}</span>
        </button>
      </Tooltip>
    </div>
  )
}

/** The time bar, the next step and the prompts, at the top of the sheet while the mode is on. */
export function AttentionStripPiece() {
  const { prefs, code, local, pickRequest } = useAttentionMode()
  const shell = useModuleHost().shell ?? null
  if (!prefs.on || code === null || local === null || shell === null) return null
  // Wired in the mode's code, which is there by now: none of it comes with the first page.
  const { AttentionStripWiring } = code
  return (
    <AttentionStripWiring prefs={prefs} local={local} pickRequest={pickRequest} shell={shell} />
  )
}
