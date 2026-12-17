import { describe, expect, it } from 'vitest'
import { PLUGIN_LIMITS } from './limits'
import { readUiTree } from './ui-tree'

// The tree a plugin sends for its panel is checked before the app draws anything from it: only
// the node types of version 1, bounded in count, size and depth, with no password field and no
// image that is not what it says it is.

const PNG = btoa(String.fromCharCode(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0))
const JPEG = btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0, 0, 0))
const WEBP = btoa('RIFF\u0000\u0000\u0000\u0000WEBPVP8 ')
const SVG = btoa('<svg xmlns="http://www.w3.org/2000/svg"></svg>')

const FULL = {
  type: 'stack',
  children: [
    { type: 'heading', level: 2, text: 'Contagem' },
    { type: 'text', text: '<b>não é HTML</b>' },
    { type: 'row', children: [{ type: 'divider' }, { type: 'code', text: 'x', language: 'js' }] },
    { type: 'list', ordered: true, items: [{ type: 'text', text: 'um' }] },
    { type: 'button', label: 'Contar', action: 'count' },
    { type: 'field', name: 'min', label: 'Mínimo', kind: 'number', value: 3 },
    { type: 'field', name: 'all', label: 'Todas', kind: 'checkbox', value: true },
    {
      type: 'field',
      name: 'mode',
      label: 'Modo',
      kind: 'select',
      value: 'a',
      options: [{ value: 'a', label: 'A' }],
    },
    { type: 'link', note: 'Estudos/Nota.md', label: 'Abrir' },
    { type: 'image', format: 'png', bytes: PNG, alt: 'gráfico' },
    { type: 'image', format: 'jpeg', bytes: JPEG, alt: '' },
    { type: 'image', format: 'webp', bytes: WEBP, alt: '' },
  ],
}

function refused(tree: unknown): void {
  expect(readUiTree(tree)).toMatchObject({ ok: false })
}

describe('readUiTree', () => {
  it('accepts every node of version 1', () => {
    expect(readUiTree(FULL)).toEqual({ ok: true, tree: FULL })
  })

  it('refuses node types it does not know, and HTML in any form', () => {
    refused({ type: 'html', html: '<img onerror=alert(1)>' })
    refused({ type: 'iframe', src: 'https://example.com' })
    refused({ type: 'stack', children: [{ type: 'script', text: 'x' }] })
    refused({ type: 'text', text: 'x', html: '<b>x</b>' })
  })

  it('draws a still tree in a note: no button nor field, at any depth', () => {
    expect(readUiTree(FULL, { still: true })).toMatchObject({
      ok: false,
      reason: 'Um bloco numa nota não tem botões nem campos.',
    })
    const deep = {
      type: 'list',
      items: [{ type: 'row', children: [{ type: 'button', label: 'Ir', action: 'go' }] }],
    }
    expect(readUiTree(deep)).toMatchObject({ ok: true })
    expect(readUiTree(deep, { still: true })).toMatchObject({ ok: false })
    const still = { type: 'stack', children: [{ type: 'text', text: '12 palavras' }] }
    expect(readUiTree(still, { still: true })).toEqual({ ok: true, tree: still })
  })

  it('has no password field', () => {
    refused({ type: 'field', name: 'senha', label: 'Senha', kind: 'password' })
  })

  it('refuses fields whose value does not match their kind, and options outside select', () => {
    refused({ type: 'field', name: 'a', label: 'A', kind: 'number', value: '3' })
    refused({ type: 'field', name: 'a', label: 'A', kind: 'checkbox', value: 1 })
    refused({ type: 'field', name: 'a', label: 'A', kind: 'select' })
    refused({
      type: 'field',
      name: 'a',
      label: 'A',
      kind: 'text',
      options: [{ value: 'a', label: 'A' }],
    })
  })

  it('refuses headings outside levels 2 to 4 and actions with odd names', () => {
    refused({ type: 'heading', level: 1, text: 'Tela cheia' })
    refused({ type: 'heading', level: 5, text: 'x' })
    refused({ type: 'button', label: 'x', action: 'javascript:alert(1)' })
  })

  it('refuses SVG, images whose bytes are not their format, and bytes that are not base64', () => {
    refused({ type: 'image', format: 'svg', bytes: SVG, alt: '' })
    refused({ type: 'image', format: 'png', bytes: SVG, alt: '' })
    refused({ type: 'image', format: 'jpeg', bytes: PNG, alt: '' })
    refused({ type: 'image', format: 'png', bytes: 'not base64!', alt: '' })
  })

  it(`refuses more than ${String(PLUGIN_LIMITS.maxTreeNodes)} nodes`, () => {
    const many = (count: number) => ({
      type: 'stack',
      children: Array.from({ length: count - 1 }, () => ({ type: 'divider' })),
    })
    expect(readUiTree(many(PLUGIN_LIMITS.maxTreeNodes))).toMatchObject({ ok: true })
    refused(many(PLUGIN_LIMITS.maxTreeNodes + 1))
  })

  it(`refuses more than ${String(PLUGIN_LIMITS.maxTreeDepth)} levels, however deep`, () => {
    const deep = (levels: number) => {
      let node: unknown = { type: 'divider' }
      for (let level = 1; level < levels; level += 1) node = { type: 'stack', children: [node] }
      return node
    }
    expect(readUiTree(deep(PLUGIN_LIMITS.maxTreeDepth))).toMatchObject({ ok: true })
    refused(deep(PLUGIN_LIMITS.maxTreeDepth + 1))
    refused(deep(100_000))
  })

  it(`refuses a tree above ${String(PLUGIN_LIMITS.maxTreeBytes / 1024)} KB`, () => {
    const text = 'x'.repeat(20_000)
    const children = Array.from({ length: 14 }, () => ({ type: 'text', text }))
    refused({ type: 'stack', children })
  })
})
