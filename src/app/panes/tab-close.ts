// Closing tabs as a browser does, on plain lists of tab ids in strip order: which tabs each way
// of closing takes, and which tab the pane shows once they are gone.

/** "Fechar", "Fechar as outras", "Fechar as da direita" and "Fechar todas". */
export type TabCloseKind = 'one' | 'others' | 'right' | 'all'

/** The tabs a way of closing takes, in strip order; `at` is the tab it is asked on. */
export function tabsToClose(
  order: readonly string[],
  kind: TabCloseKind,
  at: string | null,
): string[] {
  if (kind === 'all') return [...order]
  const index = at === null ? -1 : order.indexOf(at)
  if (index === -1) return []
  if (kind === 'one') return order.slice(index, index + 1)
  if (kind === 'others') return order.filter((_, other) => other !== index)
  return order.slice(index + 1)
}

/**
 * The tab a pane shows after `closed` closed, when it showed `shown`: the nearest tab left open on
 * its right, else on its left; null when none is left. Undefined when the pane stays where it is
 * (it showed no tab, or one that did not close).
 */
export function shownAfter(
  order: readonly string[],
  closed: readonly string[],
  shown: string | null,
): string | null | undefined {
  if (shown === null || !closed.includes(shown)) return undefined
  const index = order.indexOf(shown)
  const open = (tab: string) => !closed.includes(tab)
  const right = order.slice(index + 1).find(open)
  if (right !== undefined) return right
  return order.slice(0, Math.max(0, index)).reverse().find(open) ?? null
}
