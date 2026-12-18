import { useCallback } from 'react'
import type { LocalStore } from '@/platform/types'
import { useDeviceValue } from '@/session'

// How boards are shown on this device: on the canvas or as a list (for a screen reader and the
// keyboard). One choice for every board, kept on the device, never in the vault.

export type BoardView = 'canvas' | 'list'

/**
 * The choice's texts (pt-BR). Here and not with the list's: the screen shows them before the list
 * loads, and the list's texts load with it.
 */
export const viewStrings = {
  view: 'Mostrar como',
  asCanvas: 'Quadro',
  asList: 'Lista',
  loading: 'Carregando a lista do quadro…',
  failed: 'Não foi possível carregar a lista do quadro.',
} as const

export const BOARD_VIEW_KEY = 'boards-view'

export function parseBoardView(raw: unknown): BoardView {
  return raw === 'list' ? 'list' : 'canvas'
}

/** The view chosen on this device (null until the device answers) and a way to change it. */
export function useBoardView(local: LocalStore) {
  const [view, update] = useDeviceValue<BoardView>(local, BOARD_VIEW_KEY, parseBoardView)
  const choose = useCallback(
    (next: BoardView) => {
      update(() => next)
    },
    [update],
  )
  return [view, choose] as const
}
