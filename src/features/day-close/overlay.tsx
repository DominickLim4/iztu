import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { LocalStore } from '@/platform/types'
import { go, useModuleHost } from '@/kernel'
import { createDeviceDraft, useOpenVault, useSession, type DeviceDraft } from '@/session'
import { dayCloseFacts, localDate } from '@/vault'
import { TASKS_LIST } from '@/vault/contrib/tasks-queries'
import type { DayCloseData } from './CloseDayDialog'
import { closingsToday } from './closed'
import { dayCloseLabels as text } from './labels'
import { setDayCloseOpen, useDayCloseOpening, type DayCloseOpening } from './opening'
import { closeDay, dayCloseDraftKey, parseDayCloseDraft } from './state'

// "Fechar o dia" over the shell (its piece in the shell's `overlay`): the dialog, loaded the first
// time it opens. Each opening reads the day from the index (the profile's day for the numbers, the
// tasks) and today's daily note (was the day closed already?); "Como foi?" stays on the device
// until the day is closed, and closing appends to today's daily note (see closeDay). Nothing is
// recorded in the log.

type DialogModule = typeof import('./CloseDayDialog')

let dialogPromise: Promise<DialogModule> | null = null

function loadDialog(): Promise<DialogModule> {
  dialogPromise ??= import('./CloseDayDialog').catch((error: unknown) => {
    dialogPromise = null
    throw error
  })
  return dialogPromise
}

const TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone
const fullDate = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})

interface Draft {
  v: 1
  text: string
}

/** "Como foi?" is written to the device once the typing pauses this long. */
const DRAFT_DELAY_MS = 400

/**
 * "Como foi?" of each vault on this page, kept on the device. Typed text: each key shows at once
 * and the device is written in the background (see createDeviceDraft); what still waits is written
 * when the dialog closes and when the page is hidden.
 */
const drafts = new Map<string, DeviceDraft<Draft>>()

function draftOf(local: LocalStore, vaultId: string): DeviceDraft<Draft> {
  let draft = drafts.get(vaultId)
  if (draft === undefined) {
    draft = createDeviceDraft<Draft>(
      local,
      dayCloseDraftKey(vaultId),
      (stored) => {
        const kept = parseDayCloseDraft(stored)
        return kept === '' ? null : { v: 1, text: kept }
      },
      DRAFT_DELAY_MS,
    )
    drafts.set(vaultId, draft)
  }
  return draft
}

/** The dialog, loaded the first time it opens; the shell draws it once. */
export function DayCloseOverlay() {
  const state = useDayCloseOpening()
  const isOpen = state.open
  const { announce } = useModuleHost()
  const [dialog, setDialog] = useState<DialogModule | null>(null)
  useEffect(() => {
    if (!isOpen || dialog !== null) return
    let alive = true
    loadDialog().then(
      (loaded) => {
        if (alive) setDialog(() => loaded)
      },
      () => {
        if (!alive) return
        setDayCloseOpen(false)
        announce(text.loadFailed, 'negative')
      },
    )
    return () => {
      alive = false
    }
  }, [announce, isOpen, dialog])
  if (dialog === null) return null
  return <DayCloseDialogHost dialog={dialog} state={state} />
}

function capitalize(sentence: string): string {
  return sentence.charAt(0).toUpperCase() + sentence.slice(1)
}

function DayCloseDialogHost({ dialog, state }: { dialog: DialogModule; state: DayCloseOpening }) {
  const { open: isOpen, opening, at: now } = state
  const vault = useOpenVault()
  const session = useSession()
  const { announce, local } = useModuleHost()
  const draft = draftOf(local, vault.info.vaultId)
  const kept = useSyncExternalStore(draft.subscribe, draft.getSnapshot)
  // The day as read for an opening; any other opening shows it being read.
  const [read, setRead] = useState<{ opening: number; data: DayCloseData } | null>(null)
  const data = useMemo<DayCloseData>(
    () => (read?.opening === opening ? read.data : { status: 'loading' }),
    [opening, read],
  )

  // The day is read each time the dialog opens: what happened since the last time counts.
  useEffect(() => {
    if (!isOpen) return
    let alive = true
    const time = now
    const load = async (): Promise<DayCloseData> => {
      const index = session.index()
      if (index === null) return { status: 'error' }
      const today = localDate(time)
      const [profile, tasks, closings] = await Promise.all([
        index.profile(time.toISOString(), TIME_ZONE),
        index.contribution(TASKS_LIST),
        closingsToday(vault.fs, time),
      ])
      const stats = profile.series.find((day) => day.date === today)
      return {
        status: 'ready',
        facts: dayCloseFacts(stats, tasks, today),
        closedBefore: closings > 0,
      }
    }
    load().then(
      (next) => {
        if (alive) setRead({ opening, data: next })
      },
      () => {
        if (alive) setRead({ opening, data: { status: 'error' } })
      },
    )
    return () => {
      alive = false
    }
  }, [isOpen, now, opening, session, vault])

  // What still waits to be written goes now when the dialog closes or the page is hidden.
  useEffect(() => {
    if (!isOpen) void draft.flush()
  }, [draft, isOpen])
  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === 'hidden') void draft.flush()
    }
    const leave = () => {
      void draft.flush()
    }
    document.addEventListener('visibilitychange', flush)
    window.addEventListener('pagehide', leave)
    return () => {
      document.removeEventListener('visibilitychange', flush)
      window.removeEventListener('pagehide', leave)
      void draft.flush()
    }
  }, [draft])

  const how = kept?.text ?? ''
  const onTextChange = useCallback(
    (next: string) => {
      void draft.set(next === '' ? null : { v: 1, text: next })
    },
    [draft],
  )

  const onConfirm = useCallback(async () => {
    if (data.status !== 'ready') return { closed: false as const, reason: 'error' as const }
    // Into the daily note of the day the numbers were read for (the opening), even past midnight.
    const result = await closeDay(
      { fs: vault.fs, flushPending: (path) => session.flushPending(path), at: now },
      data.facts,
      how,
    )
    if (!result.closed) return result
    await draft.set(null)
    const daily = result.daily
    announce(text.closed, 'positive', {
      action: {
        label: text.openDaily,
        run: () => {
          go({ name: 'note', path: daily })
        },
      },
    })
    return { closed: true as const }
  }, [announce, data, draft, how, now, session, vault])

  const dateLabel = useMemo(() => capitalize(fullDate.format(now)), [now])
  const { CloseDayDialog } = dialog
  return (
    <CloseDayDialog
      open={isOpen}
      onOpenChange={setDayCloseOpen}
      dateLabel={dateLabel}
      data={data}
      text={how}
      onTextChange={onTextChange}
      onConfirm={onConfirm}
    />
  )
}
