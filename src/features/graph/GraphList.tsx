import { useMemo, useState, type MouseEvent } from 'react'
import { Button } from '@/ui'
import { neighbours, type GraphModel } from './model'
import { graphStrings as text } from './strings'

// The graph as a list, for the keyboard and a screen reader: every note shown, by name, with how
// many links it has; its links open under it. Each name is a link to the note. Long lists come a
// page at a time.

const PAGE = 200

export interface GraphListProps {
  model: GraphModel
  matches: Uint8Array | null
  hrefOf: (node: number) => string
  open: (node: number, beside: boolean) => void
}

const collator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true })

export function GraphList({ model, matches, hrefOf, open }: GraphListProps) {
  const [shown, setShown] = useState(PAGE)
  const order = useMemo(() => {
    const nodes: number[] = []
    for (let i = 0; i < model.n; i++) if (matches === null || matches[i] === 1) nodes.push(i)
    return nodes.sort((a, b) => collator.compare(model.labels[a] ?? '', model.labels[b] ?? ''))
  }, [model, matches])

  const follow = (node: number) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey) return
    event.preventDefault()
    open(node, event.shiftKey)
  }

  const visible = order.slice(0, shown)
  return (
    <section className="gr-list" aria-label={text.listTitle}>
      <ul className="gr-list-items">
        {visible.map((node) => {
          const near = neighbours(model, node)
          const label = model.labels[node] ?? ''
          return (
            <li
              key={model.paths[node]}
              className="gr-list-item"
              data-center={node === model.center ? '' : undefined}
            >
              <div className="gr-list-row">
                <a className="gr-list-name" href={hrefOf(node)} onClick={follow(node)}>
                  {label}
                </a>
                {near.length === 0 ? (
                  <span className="gr-list-count">{text.listLinks(0)}</span>
                ) : null}
              </div>
              {near.length === 0 ? null : (
                <details className="gr-list-links">
                  <summary>
                    {text.listLinks(near.length)}
                    <span className="ui-visually-hidden">{text.listLinksOf(label)}</span>
                  </summary>
                  <ul>
                    {[...near]
                      .sort((a, b) =>
                        collator.compare(model.labels[a] ?? '', model.labels[b] ?? ''),
                      )
                      .map((other) => (
                        <li key={model.paths[other]}>
                          <a href={hrefOf(other)} onClick={follow(other)}>
                            {model.labels[other]}
                          </a>
                        </li>
                      ))}
                  </ul>
                </details>
              )}
            </li>
          )
        })}
      </ul>
      {order.length > shown ? (
        <div className="gr-list-more">
          <span>{text.listShown(shown, order.length)}</span>
          <Button
            size="sm"
            onClick={() => {
              setShown((now) => now + PAGE)
            }}
          >
            {text.listMore(Math.min(PAGE, order.length - shown))}
          </Button>
        </div>
      ) : null}
    </section>
  )
}
