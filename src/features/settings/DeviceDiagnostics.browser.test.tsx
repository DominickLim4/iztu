import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import type {
  DeviceDiagnostics as Diagnostics,
  DiagnosticId,
  DiagnosticResult,
} from '@/platform/types'
import { TooltipProvider } from '@/ui'
import { DeviceDiagnostics } from './DeviceDiagnostics'

// Diagnóstico do aparelho with measures that answer at once: what "Medir" lists, what "Copiar
// resultado" puts on the clipboard (or shows selected when the browser refuses), and that
// "Apagar dados do diagnóstico" asks first.

let root: Root | undefined

afterEach(() => {
  root?.unmount()
  root = undefined
  document.body.replaceChildren()
  // An own property over Navigator.prototype's getter; removing it brings the real one back.
  Reflect.deleteProperty(navigator, 'clipboard')
})

function fakeDiagnostics() {
  const ran: DiagnosticId[] = []
  let cleared = 0
  const diagnostics: Diagnostics = {
    run: (id) => {
      ran.push(id)
      const result: DiagnosticResult =
        id === 'storage.persist'
          ? { id, ok: false, error: 'prazo de 10000 ms esgotado', value: {}, ms: 10_002 }
          : id === 'storage.persisted'
            ? { id, ok: true, value: { persisted: false }, ms: 2 }
            : { id, ok: true, value: {}, ms: 1 }
      return Promise.resolve(result)
    },
    clear: () => {
      cleared++
      return Promise.resolve({ ok: true })
    },
  }
  return { diagnostics, ran, cleared: () => cleared }
}

function mount(diagnostics: Diagnostics) {
  const container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  root.render(
    <TooltipProvider>
      <DeviceDiagnostics diagnostics={diagnostics} />
    </TooltipProvider>,
  )
}

function stubClipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
}

async function measured() {
  await page.getByRole('button', { name: 'Medir', exact: true }).click()
  await expect
    .element(page.getByRole('status').filter({ hasText: /^Medido em/ }))
    .toMatchTextContent(/1 medida não funcionou/)
}

describe('Diagnóstico do aparelho', () => {
  it('runs every measure in order and lists what each found, the failure in words', async () => {
    const fake = fakeDiagnostics()
    mount(fake.diagnostics)
    await measured()
    expect(fake.ran).toEqual([
      'env',
      'storage.persisted',
      'storage.persist',
      'storage.estimate',
      'opfs',
      'idb',
      'crypto.primitives',
      'crypto.key-kept',
      'pbkdf2',
      'argon2',
      'sw',
    ])
    const results = page.getByRole('group', { name: 'Resultado do diagnóstico' })
    await expect.element(results).toMatchTextContent(/Pedido de dados persistentesNão funcionou/)
    await expect.element(results).toMatchTextContent(/prazo de 10000 ms esgotado/)
    await expect
      .element(results)
      .toMatchTextContent(/Não: o navegador pode apagar os dados se faltar espaço/)
    await expect.element(page.getByRole('button', { name: 'Medir de novo' })).toBeVisible()
  })

  it('copies the fixed text form, version and date on top', async () => {
    let copied = ''
    stubClipboard((value) => {
      copied = value
      return Promise.resolve()
    })
    mount(fakeDiagnostics().diagnostics)
    await measured()
    await page.getByRole('button', { name: 'Copiar resultado' }).click()
    await expect
      .element(page.getByRole('status').filter({ hasText: 'Resultado copiado' }))
      .toBeVisible()
    const lines = copied.split('\n')
    expect(lines.slice(0, 2)).toEqual([
      'study-dom: diagnóstico do aparelho',
      `versão: ${__APP_VERSION__}`,
    ])
    expect(lines).toHaveLength(14)
    expect(lines).toContain('storage.persist: erro 10002 ms; erro="prazo de 10000 ms esgotado"')
  })

  it('shows the text selected, to copy by hand, when the browser refuses the clipboard', async () => {
    stubClipboard(() => Promise.reject(new DOMException('denied', 'NotAllowedError')))
    mount(fakeDiagnostics().diagnostics)
    await measured()
    await page.getByRole('button', { name: 'Copiar resultado' }).click()
    await expect.element(page.getByRole('alert')).toMatchTextContent(/não deixou copiar/)
    const area = page.getByRole('textbox', { name: 'Texto do resultado' })
    await expect.element(area).toHaveFocus()
    const element = area.element() as HTMLTextAreaElement
    expect(element.value.startsWith('study-dom: diagnóstico do aparelho\n')).toBe(true)
    expect(element.selectionStart).toBe(0)
    expect(element.selectionEnd).toBe(element.value.length)
  })

  it('asks before clearing; cancelling keeps everything, confirming clears the list', async () => {
    const fake = fakeDiagnostics()
    mount(fake.diagnostics)
    await measured()
    await page.getByRole('button', { name: 'Apagar dados do diagnóstico' }).click()
    const dialog = page.getByRole('alertdialog', { name: 'Apagar dados do diagnóstico?' })
    await dialog.getByRole('button', { name: 'Cancelar' }).click()
    await expect.element(dialog).not.toBeInTheDocument()
    expect(fake.cleared()).toBe(0)
    await expect
      .element(page.getByRole('group', { name: 'Resultado do diagnóstico' }))
      .toBeVisible()

    await page.getByRole('button', { name: 'Apagar dados do diagnóstico' }).click()
    await dialog.getByRole('button', { name: 'Apagar dados do diagnóstico' }).click()
    await expect
      .element(page.getByRole('status').filter({ hasText: 'Dados do diagnóstico apagados.' }))
      .toBeVisible()
    expect(fake.cleared()).toBe(1)
    expect(page.getByRole('group', { name: 'Resultado do diagnóstico' }).query()).toBeNull()
    await expect.element(page.getByRole('button', { name: 'Medir', exact: true })).toBeVisible()
  })
})
