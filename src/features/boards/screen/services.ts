import { createContext } from 'react'
import type { MarkdownNode } from '@/kernel'
import type { VaultPath } from '@/platform/types'
import type { DeviceValue } from '@/session'
import type { Cameras } from './camera'

// What a board's canvas asks of the app around it: the status line, the app's shortcuts, the
// notes' Markdown reader, where each board was looked at last (this device), and opening a file
// or a note a board points to. The board's route provides them from the module host and the pane;
// without a provider (a test of the canvas alone) the canvas works with none of them: nothing is
// said, nothing opens, the camera starts fitted.

export interface BoardServices {
  /** The board's file, for the notes a `[[link]]` in it names. */
  path: VaultPath | null
  announce: (message: string, tone: 'positive' | 'negative') => void
  /** Runs the app's command whose shortcut this is, and says whether it did (see ModuleHost). */
  shortcut: (event: KeyboardEvent) => boolean
  /** ⌘ instead of Ctrl. */
  apple: boolean
  /** The notes' Markdown reader, loaded on demand. */
  markdown: (() => Promise<(markdown: string) => MarkdownNode>) | null
  /** Where each board of the vault was looked at last, on this device; null: not kept. */
  cameras: DeviceValue<Cameras> | null
  /** Opens a file of the vault beside the board, as a link of the notes opens it. */
  openFile: (path: VaultPath) => void
  /** The file a `[[link]]` of the board names; null when no file is. */
  resolveLink: (target: string) => Promise<VaultPath | null>
}

export const NO_SERVICES: BoardServices = {
  path: null,
  announce: () => undefined,
  shortcut: () => false,
  apple: false,
  markdown: null,
  cameras: null,
  openFile: () => undefined,
  resolveLink: () => Promise.resolve(null),
}

export const BoardServicesContext = createContext<BoardServices>(NO_SERVICES)
