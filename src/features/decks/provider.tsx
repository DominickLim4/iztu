import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { go, useModuleHost } from '@/kernel'
import type { VaultPath } from '@/platform/types'
import { useOpenVault } from '@/session'
import { decksLabels as text } from './labels'
import { DECKS_FOLDER, libraryPlace, packPlace } from './places'
import { provideRequests } from './requests'

// Flashcards' provider, mounted around the shell while a vault is open: "Novo pacote" and "Nova
// categoria" are dialogs of the app, so "Novo", the palette, the first steps and the screens open
// them from anywhere. Their code loads the first time one is asked for. Light: the first load
// carries it.

type DialogsCode = typeof import('./dialogs')

let loadingDialogs: Promise<DialogsCode> | null = null

/** The dialogs' code, kept once it arrived; a failed load is forgotten, so the next try loads. */
function loadDialogs(): Promise<DialogsCode> {
  loadingDialogs ??= import('./dialogs').catch((error: unknown) => {
    loadingDialogs = null
    throw error
  })
  return loadingDialogs
}

interface Dialog {
  kind: 'deck' | 'category'
  category: VaultPath
}

export function DecksProvider({ children }: { children: ReactNode }) {
  const host = useModuleHost()
  const vault = useOpenVault()
  const [code, setCode] = useState<DialogsCode | null>(null)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  // Kept after closing, so the dialog's content stays while it fades out.
  const [last, setLast] = useState<Dialog>({ kind: 'deck', category: DECKS_FOLDER })

  // Read when a dialog fails to load, so a new host never asks again for the requests.
  const latest = useRef(host)
  useLayoutEffect(() => {
    latest.current = host
  })

  const open = useCallback((next: Dialog) => {
    loadDialogs().then(
      (loaded) => {
        setCode(loaded)
        setLast(next)
        setDialog(next)
      },
      () => {
        latest.current.announce(text.loadFailed, 'negative')
      },
    )
  }, [])

  useEffect(
    () =>
      provideRequests({
        newDeck: (category) => {
          open({ kind: 'deck', category })
        },
        newCategory: (category) => {
          open({ kind: 'category', category })
        },
      }),
    [open],
  )

  const close = (isOpen: boolean) => {
    if (!isOpen) setDialog(null)
  }
  return (
    <>
      {children}
      {code === null ? null : (
        <>
          <code.NewDeckDialog
            key={`deck-${vault.info.vaultId}`}
            open={dialog?.kind === 'deck'}
            onOpenChange={close}
            category={last.category}
            onCreated={(dir) => {
              go(packPlace(dir))
            }}
          />
          <code.NewCategoryDialog
            key={`category-${vault.info.vaultId}`}
            open={dialog?.kind === 'category'}
            onOpenChange={close}
            parent={last.category}
            onCreated={(path) => {
              go(libraryPlace(path))
            }}
          />
        </>
      )}
    </>
  )
}
