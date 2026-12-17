// Iztu plugin API, version 1.
//
// A plugin is a folder in the vault, `.studydom/plugins/<id>/`, with `plugin.json` and `main.js`.
// `main.js` runs in a worker of its own, isolated from the app: no network, no storage, no page.
// The global `iztu` below is everything it can reach, and every call is checked by the app against
// the permissions the plugin declared and the person accepted. Calls are asynchronous; a refused
// call rejects with an `IztuError` whose `code` says why ('not-allowed' when the permission is
// missing).
//
// plugin.json:
//   {
//     "id": "word-count",                // = the folder's name; 2 to 40 of a-z, 0-9 and '-'
//     "name": "Word count",              // up to 60 characters
//     "version": "1.0.0",                // semantic version
//     "apiVersion": 1,
//     "description": "Counts words.",    // optional, up to 280 characters
//     "permissions": { "commands": true, "panel": true, "notesRead": [""] }
//   }
//
// Permissions (anything not declared is refused):
//   commands: true        commands in the palette, named "<plugin name>: <title>"
//   panel: true           a panel of the plugin, drawn by the app from `iztu.ui.show`
//   notesRead: string[]   folders of the vault whose notes it may read; "" is the whole vault
//   notesWrite: string[]  folders where it may create and change notes ("" is the whole vault);
//                         reading needs notesRead as well
//   log: true             events of its own in the vault's log
//   settings: true        a settings file of its own
//   home: true            a block on Início (the home screen), drawn by the app from
//                         `iztu.home.show`
//   blocks: string[]      languages of fenced blocks it draws in notes (```contagem): see
//                         `iztu.blocks.render`. A language the app already draws or highlights
//                         (quiz, python, …) is never the plugin's.
// The vault's .studydom folder is never reachable, nor content of a class mounted in the vault.
// Limits: 100 calls at once then 20 per second, 10 s per call, 1 MiB per message; the worker must
// not block for more than a few seconds. Writing: 20 different notes per run of its commands (or
// per hour outside them) before the app asks the person; if they say no, the other writes of that
// run are refused with 'not-allowed'.

/** A value that survives JSON. */
export type JsonValue =
  null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue }

/** Why a call was refused. */
export type IztuErrorCode =
  'not-allowed' | 'invalid' | 'not-found' | 'conflict' | 'too-large' | 'busy' | 'timeout' | 'failed'

export interface IztuError extends Error {
  readonly name: 'IztuError'
  readonly code: IztuErrorCode
}

// The interface the app draws for a plugin: a small tree of these nodes (at most 2000 nodes,
// 256 KB, 32 levels). Text is shown as text, never as HTML.

export interface UiStack {
  type: 'stack'
  children: UiNode[]
}
export interface UiRow {
  type: 'row'
  children: UiNode[]
}
export interface UiHeading {
  type: 'heading'
  level: 2 | 3 | 4
  text: string
}
export interface UiText {
  type: 'text'
  text: string
}
export interface UiList {
  type: 'list'
  items: UiNode[]
  ordered?: boolean
}
export interface UiCode {
  type: 'code'
  text: string
  language?: string
}
export interface UiDivider {
  type: 'divider'
}
/** Pressing it sends `action` (with the panel's field values) to `iztu.on('action', …)`. */
export interface UiButton {
  type: 'button'
  label: string
  action: string
}
/** There is no password field: a plugin never asks for one. */
export interface UiField {
  type: 'field'
  name: string
  label: string
  kind: 'text' | 'number' | 'checkbox' | 'select'
  value?: string | number | boolean
  /** For 'select' only. */
  options?: { value: string; label: string }[]
}
/** Opens a note; only notes inside the folders the plugin may read. */
export interface UiLink {
  type: 'link'
  note: string
  label?: string
}
/** An image the plugin made; SVG is not accepted. */
export interface UiImage {
  type: 'image'
  format: 'png' | 'jpeg' | 'webp'
  /** The image's bytes; base64 text is accepted too. */
  bytes: Uint8Array | ArrayBuffer | string
  alt: string
}

export type UiNode =
  | UiStack
  | UiRow
  | UiHeading
  | UiText
  | UiList
  | UiCode
  | UiDivider
  | UiButton
  | UiField
  | UiLink
  | UiImage

export type FieldValue = string | number | boolean

export interface Note {
  path: string
  text: string
  /** Give it back to `notes.write` to change the note only if nobody changed it since. */
  revision: string
}

export interface NoteEntry {
  path: string
  title: string
}

export interface NoteQuery {
  text?: string
  tag?: string
  folder?: string
  /** 1 to 200; 50 by default. */
  limit?: number
}

export interface Command {
  /** 1 to 40 of a-z, 0-9 and '-', starting with a letter; unique in the plugin. */
  name: string
  /** Shown in the palette after the plugin's name; up to 80 characters. */
  title: string
  run(): void | Promise<void>
}

export interface IztuEvents {
  /** A note was opened; only notes inside the folders the plugin may read. */
  noteOpened: { path: string }
  /** A button of the plugin's panel or of its block on Início was pressed. */
  action: { action: string; values: Record<string, FieldValue>; from: 'panel' | 'home' }
}

/**
 * Draws one fenced block from the text inside it (the note's own text, never changed by the
 * plugin). Returns the tree to show, without buttons or fields: a block in a note shows, it does
 * not ask. It has 3 s to answer; late, failing or with the plugin off, the block shows its code.
 */
export type BlockDrawer = (source: string) => UiNode | Promise<UiNode>

export interface Iztu {
  readonly apiVersion: 1
  commands: {
    /** Needs `commands`. */
    register(command: Command): Promise<void>
  }
  ui: {
    /** Draws the plugin's panel. Needs `panel`. */
    show(tree: UiNode): Promise<void>
    /** A short message to the person, shown with the plugin's name; up to 500 characters. */
    notify(text: string): Promise<void>
  }
  notes: {
    /** Needs `notesRead` covering the path. */
    read(path: string): Promise<Note>
    /** The notes of a folder ("" for the whole vault). Needs `notesRead`. */
    list(folder: string): Promise<NoteEntry[]>
    /** Search through the app's index. Needs `notesRead`. */
    query(query: NoteQuery): Promise<NoteEntry[]>
    /**
     * Creates a note (without `revision`) or changes one (with the revision `read` gave). Only
     * `.md` files inside `notesWrite`. Without `revision` it only creates: an existing note is a
     * 'conflict'. With a revision the note no longer has (it changed since the read) nothing is
     * written and it rejects with 'conflict': read again and redo the change. The previous version
     * goes to the vault's trash. The `id` in the note's frontmatter is the app's: a write that adds,
     * changes or removes it (or creates a note with one) is 'not-allowed'. Past 20 notes in a run
     * the person is asked first. Resolves with the note's new revision.
     */
    write(
      path: string,
      text: string,
      options?: { revision?: string },
    ): Promise<{ revision: string }>
  }
  home: {
    /**
     * Draws the plugin's block on Início, under its name, in place of the one drawn before. The
     * person can hide it or move it in "Organizar Início"; it goes away when the plugin stops.
     * Its buttons reach `iztu.on('action', …)` with `from: 'home'`. Needs `home`.
     */
    show(tree: UiNode): Promise<void>
  }
  blocks: {
    /**
     * Draws fenced blocks of `language` (one of the `blocks` the plugin declared) in notes,
     * with `draw`. Refused ('not-allowed') for a language not declared or one the app already
     * draws, and ('conflict') when another plugin draws it. Needs `blocks`.
     */
    render(language: string, draw: BlockDrawer): Promise<void>
  }
  log: {
    /**
     * Appends an event of the plugin's own, of kind `plugin.<id>.<kind>`, to this device's log in
     * the vault (append-only: never changed nor removed by the plugin). `kind`: 1 to 40 of a-z,
     * 0-9 and '-', starting with a letter; `data`: JSON up to 2 KB. Needs `log`.
     */
    append(kind: string, data?: JsonValue): Promise<void>
  }
  settings: {
    /**
     * The plugin's own settings, kept in the vault (`.studydom/plugins/<id>/data.json`, which no
     * other plugin reaches), or null when there are none. Needs `settings`.
     */
    get(): Promise<JsonValue>
    /**
     * Keeps `value` (JSON up to 64 KB). If the settings changed elsewhere (another device) since
     * this plugin last read or wrote them here, nothing is written and it rejects with
     * 'conflict': `get` them again. Needs `settings`.
     */
    set(value: JsonValue): Promise<void>
  }
  /** Listens to an event; returns a function that stops listening. */
  on<E extends keyof IztuEvents>(event: E, listener: (data: IztuEvents[E]) => void): () => void
}

declare global {
  /** The plugin API, in a plugin's worker. */
  const iztu: Iztu
}
