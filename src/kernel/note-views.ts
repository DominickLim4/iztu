import type { ComponentType, ReactNode } from 'react'
import type { VaultPath } from '@/platform/types'

// The notes' reader and writer as a module's screen draws them without importing the notes (the
// module host's `notes`): a note read, with annotations drawn over it, and a note written in a page
// of the module's own, on the notes' save pipeline. The notes own both; these are their props.

// ---- annotations over a note being read -----------------------------------------------------------

/** A stretch of text drawn in one annotation's colour; `keys` are every annotation under it. */
export interface ReaderRun {
  start: number
  end: number
  key: string
  keys: readonly string[]
  color: string
}

/** The handle of an annotation: a button after its last character (the keyboard's way in). */
export interface ReaderHandle {
  key: string
  /** The offset it follows: the annotation's end. */
  at: number
  color: string
  /** Its accessible name ("Marca amarela com comentário"). */
  label: string
  /** Shown with a visible sign (an annotation with a comment); otherwise only when focused. */
  comment: boolean
}

/** Text the person selected in the note: offsets in the text as read, and where it is drawn. */
export interface ReaderSelection {
  start: number
  end: number
  /** Made with the keyboard (caret browsing, a screen reader) rather than the pointer. */
  keyboard: boolean
  /** Where the selection is on the screen now; null when it is gone. */
  rect: () => DOMRect | null
}

export interface ReaderAnnotationEvent {
  /** 'peek': pointer over it or keyboard on its handle; 'leave': gone; 'activate': clicked, tapped, Enter. */
  kind: 'peek' | 'leave' | 'activate'
  key: string
  /** The element to place what shows next to (a run of the annotation, or its handle). */
  element: HTMLElement
  via: 'mouse' | 'touch' | 'keyboard'
}

/** What a reader draws over its text and tells about it. */
export interface ReaderAnnotations {
  runs: readonly ReaderRun[]
  handles: readonly ReaderHandle[]
  /** The note's text as read (what offsets count in), each time the note is drawn anew. */
  onText: (text: string) => void
  onSelection: (selection: ReaderSelection | null) => void
  onAnnotation: (event: ReaderAnnotationEvent) => void
}

// ---- tools a page adds to the writer ------------------------------------------------------------

/** What a tool added by the app (an activity) can do with the text, and how it should look. */
export interface WriterControls {
  /** Puts a fenced block of `language` with `source` at the caret, as one edit. */
  insertBlock: (language: string, source: string) => void
  /** Gives the keyboard back to the text. */
  focusText: () => void
  /** The bar is narrow: show an icon with the name, not the name. */
  compact: boolean
  /** Spread on the tool's button: it joins the bar's arrow-key order. */
  toolProps: { 'data-tool': string }
}

// ---- the views ----------------------------------------------------------------------------------

/** Images the module reads its own way (a course's assets/), each acquire paired with a release. */
export interface NoteImages {
  acquire(path: VaultPath): Promise<string>
  release(path: VaultPath): void
}

interface NoteViewProps {
  path: VaultPath
  /** Opens a note a link in the text points to, here or beside. */
  open: (path: VaultPath, options?: { beside?: boolean }) => void
  /** Shown while the notes' code comes, and when it could not come (with "Tentar de novo"). */
  texts: { loading: string; loadFailed: string }
}

export interface NoteReaderViewProps extends NoteViewProps {
  /** The accessible name of the text ("Texto da aula Busca em largura"). */
  label: string
  images?: NoteImages
  /** Drawn over the text and told what is selected and pointed at; the note never changes. */
  annotations?: ReaderAnnotations
}

export interface NoteWriterViewProps extends NoteViewProps {
  /** The text's name for the editor. */
  title: string
  /** Above the toolbar: the page's own panel, given the save state to show in it. */
  head?: (parts: { status: ReactNode }) => ReactNode
  /** Tools the page adds to the toolbar (an activity). */
  tools?: (controls: WriterControls) => ReactNode
  attachments?: {
    /** A refusal says why in the person's words; the editor shows it. */
    store: (file: File, from: VaultPath) => Promise<{ path: VaultPath } | { refused: string }>
    /** The link text the note writes for a stored file ('./assets/x.png'). */
    linkText: (path: VaultPath, from: VaultPath) => string
    images: NoteImages
  }
}

export interface NoteViews {
  /** A note read, never edited. Brings the notes' code; shows `texts` while it comes or fails. */
  Reader: ComponentType<NoteReaderViewProps>
  /** A note written in a page of the module's own, on the notes' save pipeline. */
  Writer: ComponentType<NoteWriterViewProps>
  /**
   * Starts bringing the notes' code before a view shows, for a screen that will show one soon (a
   * view then draws the note at once). A load that fails is left to the view, which says so.
   */
  prefetch(): void
}
