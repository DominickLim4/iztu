import { useId, useRef, useState } from 'react'
import { MANIFEST_LIMITS } from '@/plugins'
import { Button, Dialog, DialogClose, DialogContent } from '@/ui'
import { pluginStrings as text } from './strings'

// "Novo plugin": the name of the plugin to make. The app makes its folder in the vault (an id from
// the name, a command that says hello, the API's types) and opens its code; it stays off until the
// person turns it on.

export function NewPluginDialog({
  open,
  onOpenChange,
  onCreate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Resolves null once made (the caller moves on), or why it was not. */
  onCreate: (name: string) => Promise<string | null>
}) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [working, setWorking] = useState(false)

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (working) return
        if (!next) {
          setName('')
          setProblem(null)
        }
        onOpenChange(next)
      }}
    >
      <DialogContent
        title={text.create.title}
        description={text.create.description}
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          input.current?.focus()
        }}
        onCloseAutoFocus={(event) => {
          // Made, the app went to the plugin's code and gave its title the keyboard: it stays
          // there instead of going back to "Novo plugin…", which left with Configurações.
          const active = document.activeElement
          if (active instanceof HTMLElement && active !== document.body && active.isConnected) {
            event.preventDefault()
          }
        }}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="ghost" disabled={working}>
                {text.create.cancel}
              </Button>
            </DialogClose>
            <Button type="submit" form={`${id}-form`} variant="primary" busy={working}>
              {text.create.confirm}
            </Button>
          </>
        }
      >
        <form
          id={`${id}-form`}
          className="plg-new-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            if (working) return
            if (name.trim() === '') {
              setProblem(text.create.empty)
              input.current?.focus()
              return
            }
            setProblem(null)
            setWorking(true)
            onCreate(name.trim()).then(
              (why) => {
                setWorking(false)
                if (why !== null) setProblem(why)
                else setName('')
              },
              () => {
                setWorking(false)
                setProblem(text.create.failed)
              },
            )
          }}
        >
          <div className="ui-field">
            <label className="ui-field-label" htmlFor={`${id}-name`}>
              {text.create.nameLabel}
            </label>
            <input
              ref={input}
              id={`${id}-name`}
              name="plugin-name"
              className="ui-input"
              autoComplete="off"
              spellCheck={false}
              placeholder={text.create.namePlaceholder}
              maxLength={MANIFEST_LIMITS.name}
              value={name}
              aria-invalid={problem !== null || undefined}
              aria-describedby={problem === null ? undefined : `${id}-problem`}
              onChange={(event) => {
                setName(event.target.value)
                setProblem(null)
              }}
            />
            {problem === null ? null : (
              <p id={`${id}-problem`} className="ui-field-error" role="alert">
                {problem}
              </p>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
