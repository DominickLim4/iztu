import { useCallback, useSyncExternalStore } from 'react'
import { dayTasksSlot, focusTimerSlot, useModules, type ShellPort } from '@/kernel'
import type { LocalStore } from '@/platform/types'
import { useIndexData, useOpenVault, useToday, useVaultIndex } from '@/session'
import type { IndexedTask, VaultIndex } from '@/vault'
import { TASKS_LIST } from '@/vault/contrib/tasks-queries'
import { AttentionStrip } from './AttentionStrip'
import type { AttentionPrefs } from './prefs'

// The strip as the shell draws it (./pieces): wired to the focus timer and the day's tasks as their
// modules give them, and to the focused pane as the shell tells it (`host.shell`). Part of the
// mode's code, loaded apart from the first page.

/** Every task of the vault: the strip's steps are taken from them (Tarefas' query in the index). */
const readTasks = (index: VaultIndex): Promise<IndexedTask[]> => index.contribution(TASKS_LIST)

const NOTHING = () => undefined

interface WiringProps {
  prefs: AttentionPrefs
  local: LocalStore
  pickRequest: number
  shell: ShellPort
}

/** The strip while the mode is on; nothing when none of its parts is chosen. */
export function AttentionStripWiring(props: WiringProps) {
  const { prefs } = props
  if (!prefs.time && !prefs.step && !prefs.resume && !prefs.nudge) return null
  return <Wiring {...props} />
}

function Wiring({ prefs, local, pickRequest, shell }: WiringProps) {
  const vault = useOpenVault()
  const modules = useModules()
  // The focus timer's clock and the tick of the day's tasks, as their modules give them.
  const timer = modules.slot(focusTimerSlot).get('timer')?.value ?? null
  const focus = useSyncExternalStore(
    (listener) => timer?.subscribe(listener) ?? NOTHING,
    () => timer?.running() ?? null,
  )
  const dayTasks = modules.slot(dayTasksSlot).get('today')?.value ?? null
  // What the focused pane shows, as the shell tells it.
  const pageKey = useSyncExternalStore(shell.subscribe, () => shell.read().page.key)
  const pageTitle = useSyncExternalStore(shell.subscribe, () => shell.read().page.title)
  const index = useVaultIndex()
  const today = useToday()
  const tasks = useIndexData(readTasks)
  const readNow = useCallback(
    () => (index === null ? Promise.resolve([]) : readTasks(index)),
    [index],
  )
  // Ticked by the module that gives the day's tasks; without one, nothing is ticked.
  const tick = useCallback(
    (task: IndexedTask) => dayTasks?.toggle(task, true) ?? Promise.resolve(false),
    [dayTasks],
  )
  const focusPane = useCallback(() => {
    shell.focusPane()
  }, [shell])
  return (
    <AttentionStrip
      prefs={prefs}
      local={local}
      vaultId={vault.info.vaultId}
      focus={focus}
      pageKey={pageKey}
      pageTitle={pageTitle}
      tasks={tasks.status === 'ready' ? tasks.value : null}
      today={today}
      readTasks={readNow}
      tickTask={tick}
      pickRequest={pickRequest}
      focusPane={focusPane}
    />
  )
}
