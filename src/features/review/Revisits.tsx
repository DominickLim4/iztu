import { ArrowRight } from 'lucide-react'
import { useId } from 'react'
import { getModules, placeHref, revisitSlot, type RevisitGroup } from '@/kernel'
import { useIndexData } from '@/session'
import type { VaultIndex } from '@/vault'
import { reviewStrings as text } from './strings'

// What other areas give Revisão to see again (the training for interviews' questions last missed),
// through the app's slot: Revisão lists each group and sends to the area that asks them again,
// without knowing the area. Read from the index, again whenever it changes.

/** Items listed per group; the rest are counted. */
const SHOWN = 3

interface Group extends RevisitGroup {
  key: string
  href: string
}

async function readGroups(index: VaultIndex): Promise<Group[]> {
  const entries = [...getModules().slot(revisitSlot).entries()]
  const read = await Promise.all(
    entries.map(async ([key, entry]): Promise<Group | null> => {
      const group = await entry.value.read(index).catch(() => null)
      return group === null
        ? null
        : { ...group, key: `${entry.module.id}:${key}`, href: placeHref(entry.value.place) }
    }),
  )
  return read.flatMap((group) => (group === null || group.items.length === 0 ? [] : [group]))
}

export function RevisitGroups() {
  const groups = useIndexData(readGroups)
  if (groups.status !== 'ready' || groups.value.length === 0) return null
  return (
    <div className="rev-revisits">
      {groups.value.map((group) => (
        <RevisitGroup key={group.key} group={group} />
      ))}
    </div>
  )
}

function RevisitGroup({ group }: { group: Group }) {
  const id = useId()
  const { label, action, href, items } = group
  const rest = items.length - SHOWN
  return (
    <section className="rev-revisit" aria-labelledby={`${id}-title`} data-rise="">
      <h2 id={`${id}-title`} className="rev-revisit-title">
        {label}
        <span className="rev-quiet"> · {text.revisits.count(items.length)}</span>
      </h2>
      <ul className="rev-revisit-list">
        {items.slice(0, SHOWN).map((item) => (
          <li key={item.key}>
            <span className="rev-revisit-item">{item.title}</span>
            {item.detail === undefined ? null : <span className="rev-quiet"> · {item.detail}</span>}
          </li>
        ))}
        {rest > 0 ? <li className="rev-quiet">{text.revisits.more(rest)}</li> : null}
      </ul>
      <a className="ui-button ui-press" data-variant="secondary" data-size="sm" href={href}>
        <span className="ui-button-label">{action}</span>
        <ArrowRight aria-hidden="true" />
      </a>
    </section>
  )
}
