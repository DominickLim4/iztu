import { useSyncExternalStore } from 'react'
import { Switch } from '@/ui/Switch'
import { useCourses } from './context'
import { coursesLabels as text } from './labels'

// Cursos' row in Configurações › Revisão, "Aulas": "Perguntar antes da aula", on this device (the
// store its provider keeps). Loaded when the section shows, never with the definition.

export function PretestSettingRow() {
  const { pretest } = useCourses()
  const state = useSyncExternalStore(pretest.subscribe, pretest.getSnapshot)
  return (
    <Switch
      checked={state?.enabled ?? true}
      disabled={state === null}
      label={text.settings.pretest}
      description={text.settings.pretestText}
      onCheckedChange={(enabled) => {
        void pretest.setEnabled(enabled)
      }}
    />
  )
}
