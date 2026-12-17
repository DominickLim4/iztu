import { lazy, Suspense, useEffect, useSyncExternalStore } from 'react'
import { NoteWatcher } from './note-watcher'
import type { PluginRuntime, WriteQuestionView } from './runtime'

// What the provider draws once the runtime is loaded: the note the focused pane shows, told to
// the plugins, and the question to the person when a plugin wants to change more notes than its
// cap allows (write-budget.ts). The question's dialog loads the first time one is asked.

interface QuestionProps {
  question: WriteQuestionView | null
  onAnswer: (yes: boolean) => void
}

/** Without the dialog's code (offline before it was ever fetched) nobody can say yes: "Não". */
function Unanswerable({ onAnswer }: QuestionProps) {
  useEffect(() => {
    onAnswer(false)
  }, [onAnswer])
  return null
}

const WriteConfirmDialog = lazy(() =>
  import('./WriteConfirmDialog').then(
    (code) => ({ default: code.WriteConfirmDialog }),
    () => ({ default: Unanswerable }),
  ),
)

export function PluginsWatcher({ runtime }: { runtime: PluginRuntime }) {
  const question = useSyncExternalStore(runtime.subscribeQuestions, runtime.question)
  return (
    <>
      <NoteWatcher runtime={runtime} />
      {question === null ? null : (
        <Suspense fallback={null}>
          <WriteConfirmDialog question={question} onAnswer={runtime.answer} />
        </Suspense>
      )}
    </>
  )
}
