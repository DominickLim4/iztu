import { Check } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { KeptVaultEntry } from '@/session'
import { Button, Dialog, DialogClose, DialogContent, MoreMenu } from '@/ui'
import { VAULT_NAME_MAX, vaultNameProblem } from './vault-labels'
import { vaultsStrings } from './vaults-strings'
import './vaults.css'

// The pieces both lists of kept vaults share: the rows (the vaults of this browser, the vault
// folders of a computer) and the dialog that names a vault on this device.

/** The words a list of kept vaults speaks, which differ between a browser and a computer. */
export interface VaultListWords {
  listLabel: string
  /** The mark of the vault open here ("Aberto", "Em uso"). */
  open: string
  openAction: string
  openActionLabel: (label: string) => string
  more: (label: string) => string
}

interface VaultListProps {
  vaults: readonly KeptVaultEntry[]
  labelOf: (vault: KeptVaultEntry) => string
  words: VaultListWords
  blocked: boolean
  switching: string | null
  onOpen: (vault: KeptVaultEntry) => void
  /** The line under a vault's label. */
  meta: (vault: KeptVaultEntry) => ReactNode
  /** The items of a vault's "⋯" menu. */
  menu: (vault: KeptVaultEntry) => ReactNode
}

/**
 * One row per vault, in the order they were kept: its label, a line about it, and the mark of the
 * open one or "Abrir". The open one carries the accent bar at its left edge, which glides to the
 * next one opened.
 */
export function VaultList({
  vaults,
  labelOf,
  words,
  blocked,
  switching,
  onOpen,
  meta,
  menu,
}: VaultListProps) {
  const list = useRef<HTMLUListElement>(null)
  const [bar, setBar] = useState<{ top: number; height: number; placed: boolean } | null>(null)
  const openId = vaults.find((vault) => vault.open)?.id ?? null

  useLayoutEffect(() => {
    const measure = () => {
      const row = list.current?.querySelector<HTMLElement>('[aria-current="true"]')
      if (row === null || row === undefined) {
        setBar(null)
        return
      }
      setBar((before) => {
        const next = { top: row.offsetTop, height: row.offsetHeight }
        if (before !== null && before.top === next.top && before.height === next.height) {
          return before
        }
        // It glides only from where it already was: the first placement is not a movement.
        return { ...next, placed: before !== null }
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (list.current !== null) observer.observe(list.current)
    return () => {
      observer.disconnect()
    }
  }, [openId, vaults])

  return (
    <div className="vaults-list-wrap">
      {bar === null ? null : (
        <span
          className="vaults-bar"
          aria-hidden="true"
          data-glide={bar.placed ? '' : undefined}
          style={
            {
              '--vaults-bar-top': `${String(bar.top)}px`,
              '--vaults-bar-height': `${String(bar.height)}px`,
            } as CSSProperties
          }
        />
      )}
      <ul className="vaults-list" ref={list} aria-label={words.listLabel}>
        {vaults.map((vault) => {
          const label = labelOf(vault)
          const opening = switching === vault.id
          return (
            <li
              key={vault.id}
              className="vaults-item"
              data-vault={vault.id}
              aria-current={vault.open ? 'true' : undefined}
            >
              <div className="vaults-text">
                <span className="vaults-name" tabIndex={vault.open ? -1 : undefined}>
                  {label}
                </span>
                {meta(vault)}
              </div>
              <div className="vaults-actions">
                {vault.open ? (
                  <span className="vaults-open">
                    <Check aria-hidden="true" />
                    {words.open}
                  </span>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    busy={opening}
                    disabled={blocked}
                    aria-label={words.openActionLabel(label)}
                    onClick={() => {
                      onOpen(vault)
                    }}
                  >
                    {words.openAction}
                  </Button>
                )}
                <MoreMenu label={words.more(label)} className="vaults-more">
                  {menu(vault)}
                </MoreMenu>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

interface NameDialogProps {
  title: string
  body: string
  label: string
  hint: string
  action: string
  initial: string
  busy: boolean
  onClose: () => void
  onCloseAutoFocus: (event: Event) => void
  /** Resolves null when done (the dialog closes), or why it failed (the dialog stays). */
  onSubmit: (name: string) => Promise<string | null>
}

/** A name to give a vault: empty is allowed (the label it has without one shows). */
export function NameDialog({
  title,
  body,
  label,
  hint,
  action,
  initial,
  busy,
  onClose,
  onCloseAutoFocus,
  onSubmit,
}: NameDialogProps) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(true)
  const [value, setValue] = useState(initial)
  const [failure, setFailure] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const problem = vaultNameProblem(value)
  const working = busy || running
  const shownError = problem ?? failure

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (working) return
        setOpen(next)
      }}
    >
      <DialogContent
        title={title}
        description={body}
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          input.current?.focus()
          input.current?.select()
        }}
        onCloseAutoFocus={(event) => {
          onCloseAutoFocus(event)
          onClose()
        }}
        footer={
          <>
            <DialogClose asChild>
              <Button variant="ghost" disabled={working}>
                {vaultsStrings.cancel}
              </Button>
            </DialogClose>
            <Button type="submit" form={`${id}-form`} variant="primary" busy={working}>
              {action}
            </Button>
          </>
        }
      >
        <form
          id={`${id}-form`}
          className="vaults-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            if (working) return
            if (problem !== null) {
              input.current?.focus()
              return
            }
            setFailure(null)
            setRunning(true)
            onSubmit(value.trim()).then(
              (why) => {
                setRunning(false)
                if (why === null) setOpen(false)
                else setFailure(why)
              },
              () => {
                setRunning(false)
                setFailure(vaultsStrings.unexpected)
              },
            )
          }}
        >
          <div className="ui-field">
            <label className="ui-field-label" htmlFor={`${id}-name`}>
              {label}
            </label>
            <input
              ref={input}
              id={`${id}-name`}
              name="vault-name"
              className="ui-input"
              autoComplete="off"
              spellCheck={false}
              maxLength={VAULT_NAME_MAX * 2}
              value={value}
              aria-invalid={shownError !== null || undefined}
              aria-describedby={`${id}-hint`}
              onChange={(event) => {
                setValue(event.target.value)
                setFailure(null)
              }}
            />
            <p
              id={`${id}-hint`}
              className={shownError === null ? 'ui-field-hint' : 'ui-field-error'}
              aria-live="polite"
            >
              {shownError ?? hint}
            </p>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
