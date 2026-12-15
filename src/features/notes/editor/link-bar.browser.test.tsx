import type { Editor } from '@tiptap/core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import type { VaultPath } from '@/platform/types'
import type { LinkSuggestion } from '@/features/notes/workspace/link-directory'
import type { NoteEditorContext } from './context'
import { mountEditor, savedText, settle, testContext, unmountEditor } from './testing/mount-editor'

// "Criar nota" and "Ligar a uma nota…" in the bar over a selection, in the real editor: the words
// become a link to a note (with the words as its alias when they are not its name), the note is
// saved the usual way, one undo brings the words back, and a selection that cannot be a link
// leaves both buttons reachable but refused, with the reason.

afterEach(() => {
  unmountEditor()
})

const NOTES: LinkSuggestion[] = [
  { path: 'notes/bichos/Animais.md', title: 'Animais', folder: 'notes/bichos', text: 'Animais' },
  { path: 'notes/Aula 1.md', title: 'Aula #1', folder: 'notes', text: 'Aula 1' },
  { path: 'notes/Lagoa.md', title: 'Lagoa', folder: 'notes', text: 'Lagoa' },
]

function nameOf(path: VaultPath): string {
  return path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/u, '')
}

interface Spies {
  announced: string[]
  opened: { path: VaultPath; options: unknown }[]
  created: string[]
}

/** A context over NOTES, whose new notes land beside the test note; what it was asked is kept. */
function linkContext(overrides: Partial<NoteEditorContext> = {}): {
  context: NoteEditorContext
  spies: Spies
} {
  const spies: Spies = { announced: [], opened: [], created: [] }
  const base = testContext()
  const context: NoteEditorContext = {
    ...base,
    links: {
      ...base.links,
      suggest: (query) =>
        NOTES.filter((note) => note.title.toLowerCase().includes(query.trim().toLowerCase())),
      titled: (title) =>
        NOTES.find((note) => note.title.toLowerCase() === title.toLowerCase()) ?? null,
    },
    linkTextFor: nameOf,
    announce: (message) => {
      spies.announced.push(message)
    },
    openNote: (path, options) => {
      spies.opened.push({ path, options })
    },
    createNote: (title) => {
      spies.created.push(title)
      return Promise.resolve(
        `notes/${title.replace(/[#?]/gu, ' ').replace(/\s+/gu, ' ').trim()}.md`,
      )
    },
    ...overrides,
  }
  return { context, spies }
}

/** Selects the first `needle` of the text, with the keyboard focus in the editor. */
async function selectText(editor: Editor, needle: string): Promise<{ from: number; to: number }> {
  const ranges: { from: number; to: number }[] = []
  editor.state.doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    const at = node.textContent.indexOf(needle)
    if (at !== -1) ranges.push({ from: pos + 1 + at, to: pos + 1 + at + needle.length })
    return false
  })
  const range = ranges[0]
  if (range === undefined) throw new Error(`no ${needle}`)
  editor.chain().focus().setTextSelection(range).run()
  await vi.waitFor(() => {
    expect(document.activeElement).toBe(editor.view.dom)
  })
  return range
}

async function barButton(name: string): Promise<HTMLButtonElement> {
  return vi.waitFor(() => {
    const button = Array.from(
      document.querySelectorAll<HTMLButtonElement>('.note-bar button'),
    ).find((candidate) => candidate.getAttribute('aria-label') === name)
    if (button === undefined) throw new Error(`no "${name}" in the bar`)
    return button
  })
}

async function picker(): Promise<{ dialog: HTMLElement; search: HTMLInputElement }> {
  return vi.waitFor(() => {
    const dialog = document.querySelector<HTMLElement>('[role="dialog"].note-picker')
    const search = dialog?.querySelector<HTMLInputElement>('input[role="combobox"]')
    if (!dialog || !search) throw new Error('no picker')
    expect(document.activeElement).toBe(search)
    return { dialog, search }
  })
}

function options(dialog: HTMLElement): string[] {
  return Array.from(dialog.querySelectorAll('[role="option"] .note-suggest-title')).map(
    (option) => option.textContent,
  )
}

async function undo(editor: Editor): Promise<void> {
  editor.commands.focus()
  // The editor's Mod+Z: ⌘Z on macOS (the browser here has the machine's platform).
  await userEvent.keyboard('{ControlOrMeta>}z{/ControlOrMeta}')
}

describe('"Criar nota" in the selection bar', () => {
  it('makes the note, links the words to it, opens it, and one undo brings the words back', async () => {
    const { context, spies } = linkContext()
    const { editor, buffer, fs } = await mountEditor(
      createMemoryVaultFS(),
      'O patinho nada.\n',
      context,
    )
    await selectText(editor, 'patinho')
    ;(await barButton('Criar nota')).click()

    await vi.waitFor(() => {
      expect(spies.opened).toEqual([{ path: 'notes/patinho.md', options: { focus: true } }])
    })
    expect(spies.created).toEqual(['patinho'])
    await settle(buffer)
    expect(await savedText(fs)).toBe('O [[patinho]] nada.\n')
    expect(spies.announced).toEqual(['Nota “patinho” criada. O trecho agora leva a ela.'])

    await undo(editor)
    await settle(buffer)
    expect(await savedText(fs)).toBe('O patinho nada.\n')
  })

  it('keeps words a file name cannot hold as the title, and as the words of the link', async () => {
    const { context, spies } = linkContext()
    const { editor, buffer, fs } = await mountEditor(
      createMemoryVaultFS(),
      'Revise a Aula #2 amanhã.\n',
      context,
    )
    await selectText(editor, 'Aula #2')
    ;(await barButton('Criar nota')).click()
    await vi.waitFor(() => {
      expect(spies.opened).toHaveLength(1)
    })
    expect(spies.created).toEqual(['Aula #2'])
    await settle(buffer)
    expect(await savedText(fs)).toBe('Revise a [[Aula 2|Aula #2]] amanhã.\n')
  })

  it('finds the words again after text typed while the note was being made', async () => {
    let finish: (path: VaultPath) => void = () => undefined
    const { context } = linkContext({
      createNote: () =>
        new Promise<VaultPath>((resolve) => {
          finish = resolve
        }),
    })
    const { editor, buffer, fs } = await mountEditor(
      createMemoryVaultFS(),
      'O patinho nada.\n',
      context,
    )
    await selectText(editor, 'patinho')
    ;(await barButton('Criar nota')).click()
    editor.chain().insertContentAt(1, 'Hoje ').run()
    finish('notes/patinho.md')
    await vi.waitFor(() => {
      expect(editor.getJSON().content[0]?.content?.[1]).toMatchObject({
        type: 'wikiLink',
        attrs: { target: 'patinho', alias: null },
      })
    })
    await settle(buffer)
    expect(await savedText(fs)).toBe('Hoje O [[patinho]] nada.\n')
  })

  it('offers the note that has the words as its title instead of making a second one', async () => {
    const { context, spies } = linkContext()
    const { editor, buffer, fs } = await mountEditor(
      createMemoryVaultFS(),
      'Os animais da lagoa.\n',
      context,
    )
    await selectText(editor, 'animais')
    ;(await barButton('Criar nota')).click()

    const { dialog } = await picker()
    expect(dialog.querySelector('.ui-dialog-description')?.textContent).toBe(
      'Já existe a nota “Animais”: ligue o trecho a ela.',
    )
    expect(options(dialog)[0]).toBe('Animais')
    await userEvent.keyboard('{Enter}')

    await vi.waitFor(() => {
      expect(document.activeElement).toBe(editor.view.dom)
    })
    await settle(buffer)
    expect(await savedText(fs)).toBe('Os [[Animais|animais]] da lagoa.\n')
    expect(spies.created).toEqual([])
    expect(spies.opened).toEqual([])
  })
})

describe('"Ligar a uma nota…" in the selection bar', () => {
  it('links the words to the note chosen by search, keeping them written as they are', async () => {
    const { context, spies } = linkContext()
    const { editor, buffer, fs } = await mountEditor(
      createMemoryVaultFS(),
      'O patinho nada.\n',
      context,
    )
    await selectText(editor, 'patinho')
    ;(await barButton('Ligar a uma nota…')).click()

    const { dialog, search } = await picker()
    // The bar does not stay under the dialog.
    expect(document.querySelector('.note-bar')).toBeNull()
    expect(dialog.getAttribute('aria-describedby')).not.toBeNull()
    expect(options(dialog)).toEqual(['Animais', 'Aula #1', 'Lagoa'])
    await userEvent.keyboard('anim')
    await vi.waitFor(() => {
      expect(options(dialog)).toEqual(['Animais'])
    })
    const active = search.getAttribute('aria-activedescendant') ?? ''
    expect(document.getElementById(active)?.textContent).toContain('Animais')
    expect(dialog.querySelector('.note-picker-preview')?.textContent).toBe('patinhoabreAnimais')
    await userEvent.keyboard('{Enter}')

    await vi.waitFor(() => {
      expect(document.activeElement).toBe(editor.view.dom)
    })
    await settle(buffer)
    expect(await savedText(fs)).toBe('O [[Animais|patinho]] nada.\n')
    expect(spies.announced).toEqual(['“patinho” agora leva à nota Animais.'])
    expect(document.querySelector('.note-prose .note-wikilink')?.textContent).toBe('patinho')

    await undo(editor)
    await settle(buffer)
    expect(await savedText(fs)).toBe('O patinho nada.\n')
  })

  it('moves through the list with the arrows and links the one chosen', async () => {
    const { context } = linkContext()
    const { editor, buffer, fs } = await mountEditor(
      createMemoryVaultFS(),
      'O patinho nada.\n',
      context,
    )
    await selectText(editor, 'patinho')
    ;(await barButton('Ligar a uma nota…')).click()
    const { dialog } = await picker()
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    expect(dialog.querySelector('[aria-selected="true"]')?.textContent).toContain('Lagoa')
    await userEvent.keyboard('{Enter}')
    await settle(buffer)
    await vi.waitFor(async () => {
      expect(await savedText(fs)).toBe('O [[Lagoa|patinho]] nada.\n')
    })
    expect(document.activeElement).toBe(editor.view.dom)
  })

  it('gives the keys back to the text with the words still selected on Escape', async () => {
    const { context } = linkContext()
    const { editor, buffer } = await mountEditor(
      createMemoryVaultFS(),
      'O patinho nada.\n',
      context,
    )
    const range = await selectText(editor, 'patinho')
    ;(await barButton('Ligar a uma nota…')).click()
    await picker()
    await userEvent.keyboard('{Escape}')

    await vi.waitFor(() => {
      expect(document.querySelector('.note-picker')).toBeNull()
      expect(document.activeElement).toBe(editor.view.dom)
    })
    expect(editor.state.selection.from).toBe(range.from)
    expect(editor.state.selection.to).toBe(range.to)
    await settle(buffer)
    expect(buffer.getState().unsaved).toBe(false)
    // The bar is back over the words, for the next try.
    await barButton('Ligar a uma nota…')
  })
})

describe('the link actions from the keyboard', () => {
  it('are in the bar after Alt+F10, and the picker opens and closes back to the words', async () => {
    const { context } = linkContext()
    const { editor } = await mountEditor(createMemoryVaultFS(), 'O patinho nada.\n', context)
    const range = await selectText(editor, 'patinho')
    const button = await barButton('Ligar a uma nota…')
    await userEvent.keyboard('{Alt>}{F10}{/Alt}')
    await vi.waitFor(() => {
      expect(document.activeElement?.closest('.note-bar')).not.toBeNull()
    })
    await userEvent.keyboard('{End}')
    expect(document.activeElement).toBe(button)
    await userEvent.keyboard('{ArrowLeft}')
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Criar nota')
    await userEvent.keyboard('{ArrowRight}{Enter}')

    const { dialog } = await picker()
    expect(dialog.getAttribute('aria-modal') ?? 'true').toBe('true')
    await userEvent.keyboard('{Escape}')
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(editor.view.dom)
    })
    expect(editor.state.selection.from).toBe(range.from)
    expect(editor.state.selection.to).toBe(range.to)
  })
})

describe('a selection that cannot be a link', () => {
  it('refuses both actions, with the reason, for words over two paragraphs', async () => {
    const { context, spies } = linkContext()
    const { editor, buffer } = await mountEditor(
      createMemoryVaultFS(),
      'Primeiro parágrafo.\n\nSegundo parágrafo.\n',
      context,
    )
    editor.chain().focus().setTextSelection({ from: 3, to: 25 }).run()
    const reason = 'Selecione palavras de uma linha só.'
    for (const name of ['Criar nota', 'Ligar a uma nota…']) {
      const button = await barButton(name)
      expect(button.getAttribute('aria-disabled')).toBe('true')
      const describedBy = button.getAttribute('aria-describedby') ?? ''
      expect(document.getElementById(describedBy)?.textContent).toBe(reason)
      button.click()
    }
    await settle(buffer)
    expect(spies.announced).toEqual([reason, reason])
    expect(spies.created).toEqual([])
    expect(document.querySelector('.note-picker')).toBeNull()
    expect(buffer.getState().unsaved).toBe(false)
  })

  it('refuses code and words that are a link already', async () => {
    const { context } = linkContext()
    const { editor } = await mountEditor(
      createMemoryVaultFS(),
      'O `patinho` e o [lago](https://exemplo.org).\n',
      context,
    )
    await selectText(editor, 'patinho')
    let button = await barButton('Ligar a uma nota…')
    await vi.waitFor(() => {
      expect(button.title).toBe('Código não vira link.')
    })
    await selectText(editor, 'lago')
    button = await barButton('Criar nota')
    await vi.waitFor(() => {
      expect(button.title).toBe('O trecho já tem um link.')
    })
  })
})

describe('the [[ list', () => {
  it('links a note by its file name and shows its own title', async () => {
    const { context } = linkContext()
    const { editor, buffer, fs } = await mountEditor(createMemoryVaultFS(), 'Ver\n', context)
    editor.view.focus()
    editor.commands.setTextSelection(editor.state.doc.content.size - 1)
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(editor.view.dom)
    })
    // '[[' is how user-event types one '['.
    await userEvent.keyboard(' [[[[aula')
    await vi.waitFor(() => {
      expect(editor.getText()).toBe('Ver [[aula')
      expect(document.querySelector('.note-suggest [aria-selected="true"]')?.textContent).toContain(
        'Aula #1',
      )
    })
    await userEvent.keyboard('{Enter}')
    await settle(buffer)
    expect(await savedText(fs)).toBe('Ver [[Aula 1|Aula #1]]\n')
  })
})
