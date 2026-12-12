import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { NoteReaderViewProps, NoteViews, NoteWriterViewProps } from '@/kernel'
import { Button, Spinner } from '@/ui'
import { useNotesHost, type LoadedNotes } from './notes-host'
import { OfflineHint } from './offline/OfflineContext'
import { useAnnounce } from './shell/Announcer'
import { strings } from './strings'

// The notes' reader and writer as the module host lends them (src/kernel/note-views.ts): each
// brings the notes' code on demand, shows the module's own "loading" line meanwhile, and its "did
// not load" line with "Tentar de novo" (also by itself when the network comes back) if it fails.
// A note is read and written as the notes do: links open through the module, the status line is
// the app's, the editor saves on the notes' pipeline.

/** ⌘ instead of Ctrl in the editor's shortcut hints: given by the module host. */
export const NoteViewsAppleContext = createContext(false)

/** The notes' code, loaded when a view first shows; a failure can be tried again. */
function useLoadedNotes(): { loaded: LoadedNotes | null; failed: boolean; retry: () => void } {
  const { ensure, loaded } = useNotesHost()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const waiting = loaded === null
  useEffect(() => {
    if (!waiting) return
    let current = true
    ensure().catch(() => {
      if (current) setFailed(true)
    })
    return () => {
      current = false
    }
  }, [attempt, ensure, waiting])
  const retry = useCallback(() => {
    setFailed(false)
    setAttempt((value) => value + 1)
  }, [])
  return { loaded, failed, retry }
}

function useNoteAnnounce() {
  const announce = useAnnounce()
  return useCallback(
    (message: string, tone: 'positive' | 'negative' = 'positive') => {
      announce(message, tone)
    },
    [announce],
  )
}

function Waiting({
  texts,
  failed,
  retry,
}: {
  texts: { loading: string; loadFailed: string }
  failed: boolean
  retry: () => void
}) {
  return (
    <div className="crs-read-loading" aria-busy={!failed}>
      {failed ? (
        <div className="notes-loading-status" role="alert">
          <p>{texts.loadFailed}</p>
          <OfflineHint onOnline={retry} />
          <Button size="sm" onClick={retry}>
            {strings.notes.retry}
          </Button>
        </div>
      ) : (
        <p className="notes-loading-status" role="status">
          <Spinner size={14} label={null} />
          {texts.loading}
        </p>
      )}
    </div>
  )
}

function NoteReaderView({ path, label, open, texts, images, annotations }: NoteReaderViewProps) {
  const { loaded, failed, retry } = useLoadedNotes()
  const apple = useContext(NoteViewsAppleContext)
  const announce = useNoteAnnounce()
  if (loaded === null) return <Waiting texts={texts} failed={failed} retry={retry} />
  const { NoteReader } = loaded.module
  return (
    <NoteReader
      key={path}
      runtime={loaded.runtime}
      path={path}
      label={label}
      open={open}
      announce={announce}
      apple={apple}
      {...(images === undefined ? {} : { courseImages: images })}
      {...(annotations === undefined ? {} : { annotations })}
    />
  )
}

function NoteWriterView({
  path,
  title,
  open,
  texts,
  head,
  tools,
  attachments,
}: NoteWriterViewProps) {
  const { loaded, failed, retry } = useLoadedNotes()
  const apple = useContext(NoteViewsAppleContext)
  const announce = useNoteAnnounce()
  if (loaded === null) return <Waiting texts={texts} failed={failed} retry={retry} />
  const { NoteWriter, AttachmentRefusal } = loaded.module
  return (
    <NoteWriter
      key={path}
      runtime={loaded.runtime}
      path={path}
      title={title}
      apple={apple}
      open={open}
      announce={announce}
      {...(head === undefined ? {} : { head })}
      {...(tools === undefined ? {} : { tools })}
      {...(attachments === undefined
        ? {}
        : {
            attachments: {
              store: async (file: File, from: string) => {
                const stored = await attachments.store(file, from)
                if ('refused' in stored) throw new AttachmentRefusal(stored.refused)
                return stored.path
              },
              linkText: attachments.linkText,
              images: attachments.images,
            },
          })}
    />
  )
}

/** The views the module host lends; one object for the app's life. */
export const NOTE_VIEWS: Omit<NoteViews, 'prefetch'> = {
  Reader: NoteReaderView,
  Writer: NoteWriterView,
}
