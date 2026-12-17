import hljs from 'highlight.js'
import { describe, expect, it } from 'vitest'
import { CODE_FENCE_LANGUAGES } from '@/kernel/code-fences'
import { CODE_LANGUAGES } from './highlight'
import { runnableLang } from './ScriptRun'

// The kernel's list of the fence words the notes keep as code: the editor reads it to never hand
// such a block to a plugin, and the plugins' runtime to say why a plugin does not draw one. A
// language added to the editor's picker (with the names its grammar answers to) or made runnable
// must be in the list, and the list names nothing else.

describe('the fence words the notes keep as code', () => {
  it('are the languages of the picker, with the names their grammars answer to', () => {
    const names = new Set<string>()
    for (const { id } of CODE_LANGUAGES) {
      names.add(id)
      for (const alias of hljs.getLanguage(id)?.aliases ?? []) names.add(alias)
    }
    expect([...CODE_FENCE_LANGUAGES].sort()).toEqual([...names].sort())
  })

  it('hold every language a block runs in', () => {
    for (const name of ['py', 'python', 'js', 'javascript', 'ts', 'typescript']) {
      expect(runnableLang(name), name).not.toBeNull()
      expect(CODE_FENCE_LANGUAGES.has(name), name).toBe(true)
    }
  })
})
