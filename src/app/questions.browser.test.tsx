import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { createMemoryPlatform } from '@/platform/memory/memory'
import { createSession, type Session } from '@/session'
import { createIndex, createMemoryIndexCache, readEvents } from '@/vault'
import { App } from './App'
import { GUIDES_KEY } from './guides/guides'
import { createSidebarState } from './shell/sidebar-state'
import { applyThemeToDocument } from './theme/ThemeContext'
import { DEFAULT_THEME_SETTING, createThemeController } from './theme/theme'

// Questões in the app: a practice by the keyboard alone (letters, numbers, Enter), the options as
// cards (a click anywhere on one, the arrows, Space and Enter), right and wrong shown on the cards
// and said in the live region, the round's progress, certo/errado as two big choices, leaving in the
// middle and coming back to "Continuar", and "Mover para a lixeira" with "Desfazer" that puts the
// question back exactly where it was.

let root: Root | undefined

beforeEach(async () => {
  await page.viewport(1280, 900)
  location.hash = '#/'
})

afterEach(() => {
  root?.unmount()
  root = undefined
  document.body.replaceChildren()
  delete document.documentElement.dataset['motion']
})

const TOPIC = [
  '# Redes',
  '',
  '```quiz',
  'id: q-1',
  'question: Qual camada roteia pacotes?',
  'options: [Enlace, Rede, Transporte]',
  'answer: 1',
  'explanation: O IP é da camada de rede.',
  '```',
  '',
  '```quiz',
  'id: q-2',
  'question: O UDP garante a entrega.',
  'options: [Certo, Errado]',
  'answer: 1',
  '```',
  '',
  '```quiz',
  'id: q-3',
  'question: Quais são protocolos de transporte?',
  'options: [TCP, IP, UDP]',
  'answer: [0, 2]',
  '```',
  '',
].join('\n')

async function mount(): Promise<Session> {
  const platform = createMemoryPlatform()
  await platform.local.set(GUIDES_KEY, 'off')
  const session = createSession(platform, {
    save: () => undefined,
    createIndex: (vault) => createIndex(vault.fs, vault.info.vaultId, createMemoryIndexCache()),
  })
  const theme = createThemeController(
    {
      local: platform.local,
      systemQuery: {
        matches: false,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      },
      apply: applyThemeToDocument,
    },
    DEFAULT_THEME_SETTING,
  )
  const sidebar = createSidebarState(platform.local, false)
  const container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await session.open()
  root.render(
    <App platform={platform} session={session} theme={theme} sidebar={sidebar} apple={false} />,
  )
  await userEvent.click(page.getByRole('button', { name: 'Começar' }))
  await expect.element(page.getByRole('heading', { level: 1 })).toBeVisible()
  await session.vaultFs()?.write('questions/Redes.md', TOPIC)
  location.hash = '#/questions'
  await expect.element(page.getByRole('heading', { level: 1, name: 'Questões' })).toBeVisible()
  await expect.element(page.getByRole('checkbox', { name: 'Escolher Redes' })).toBeVisible()
  return session
}

async function startAll(): Promise<void> {
  await userEvent.click(page.getByRole('checkbox', { name: 'Escolher Redes' }))
  await userEvent.click(page.getByRole('button', { name: 'Começar (3 questões)' }))
}

describe('Questões', () => {
  it('answers by the keyboard alone, certo/errado as two choices, several right ones', async () => {
    document.documentElement.dataset['motion'] = 'reduce'
    await mount()
    await startAll()

    // One right option: a letter chooses it, another letter moves the choice; Enter answers.
    await expect.element(page.getByText('Qual camada roteia pacotes?')).toBeVisible()
    await userEvent.keyboard('a')
    await expect.element(page.getByRole('radio', { name: 'Enlace' })).toBeChecked()
    await userEvent.keyboard('b')
    await expect.element(page.getByRole('radio', { name: 'Enlace' })).not.toBeChecked()
    await expect.element(page.getByRole('radio', { name: 'Rede' })).toBeChecked()
    await userEvent.keyboard('{Enter}')
    await expect.element(page.getByText('Você acertou.')).toBeVisible()
    await expect.element(page.getByText('O IP é da camada de rede.')).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Próxima' })).toHaveFocus()
    await userEvent.keyboard('{Enter}')

    // Certo ou errado: the two options, without letters, as the two choices of the question.
    await expect.element(page.getByText('O UDP garante a entrega.')).toBeVisible()
    const choices = page.getByRole('radiogroup', { name: 'O UDP garante a entrega.' })
    expect(choices.getByRole('radio').elements()).toHaveLength(2)
    expect(
      document.querySelector('.qz-options[data-kind="truefalse"] .qz-option-letter'),
    ).toBeNull()
    await userEvent.keyboard('1')
    await userEvent.keyboard('{Enter}')
    await expect.element(page.getByText('Você errou. A afirmação está errada.')).toBeVisible()
    await userEvent.keyboard('{Enter}')

    // Several right ones: a group of checkboxes, each key toggles its own.
    await expect.element(page.getByText('Mais de uma certa')).toBeVisible()
    expect(
      page.getByRole('group', { name: 'Quais são protocolos de transporte?' }).elements(),
    ).toHaveLength(1)
    await userEvent.keyboard('1')
    await userEvent.keyboard('3')
    await expect.element(page.getByRole('checkbox', { name: 'TCP' })).toBeChecked()
    await expect.element(page.getByRole('checkbox', { name: 'UDP' })).toBeChecked()
    await userEvent.keyboard('{Enter}')
    await expect.element(page.getByText('Você acertou.')).toBeVisible()
    await userEvent.keyboard('{Enter}')

    await expect.element(page.getByRole('heading', { level: 1, name: 'Resultado' })).toHaveFocus()
    await expect.element(page.getByText('Você acertou 2 de 3 questões.')).toBeInTheDocument()
    await expect.element(page.getByRole('button', { name: 'Refazer as que errei' })).toBeVisible()
  })

  it('leaves the keys typed in a dialog over the practice to the dialog', async () => {
    const session = await mount()
    await startAll()
    await expect.element(page.getByText('Qual camada roteia pacotes?')).toBeVisible()
    await userEvent.click(page.getByText('Rede', { exact: true }))

    // "Novo tema" from the palette, over the practice: its field has no type attribute.
    await userEvent.keyboard('{Control>}k{/Control}')
    await userEvent.keyboard('Novo tema')
    await userEvent.keyboard('{Enter}')
    const name = page.getByRole('textbox', { name: 'Nome do tema' })
    await userEvent.click(name)
    await userEvent.keyboard('Cabide')
    await expect.element(name).toHaveValue('Cabide')
    // The practice behind the dialog (hidden from the accessibility tree meanwhile) kept its choice.
    const options = [...document.querySelectorAll('.qz-option')]
    expect(options.map((option) => option.getAttribute('aria-checked'))).toEqual([
      'false',
      'true',
      'false',
    ])

    // Enter makes the topic, and answers nothing.
    await userEvent.keyboard('{Enter}')
    await expect.element(page.getByRole('heading', { level: 1, name: 'Cabide' })).toBeVisible()
    expect(document.body.textContent).not.toContain('Você acertou.')
    const fs = session.vaultFs()
    if (fs === null) throw new Error('no vault')
    const { events } = await readEvents(fs)
    expect(events.filter((event) => event.type === 'activity')).toEqual([])
  })

  it('takes the keyboard to the next question, so it is read out', async () => {
    document.documentElement.dataset['motion'] = 'reduce'
    await mount()
    await startAll()
    await userEvent.keyboard('b')
    await userEvent.keyboard('{Enter}')
    await expect.element(page.getByRole('button', { name: 'Próxima' })).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    const statement = page.getByText('O UDP garante a entrega.')
    await expect.element(statement).toHaveFocus()
    // From there the keys still answer.
    await userEvent.keyboard('2')
    await expect.element(page.getByRole('radio', { name: 'Errado' })).toBeChecked()
  })

  it('takes the keyboard to the next question when the correction comes at the end', async () => {
    document.documentElement.dataset['motion'] = 'reduce'
    await mount()
    await userEvent.click(page.getByRole('checkbox', { name: 'Escolher Redes' }))
    await userEvent.click(page.getByRole('radio', { name: 'No fim' }))
    await userEvent.click(page.getByRole('button', { name: 'Começar (3 questões)' }))
    await userEvent.keyboard('b')
    await userEvent.click(page.getByRole('button', { name: 'Responder' }))
    await expect.element(page.getByText('O UDP garante a entrega.')).toHaveFocus()
  })

  it('chooses by a click anywhere on a card, moves with the arrows, and answers with Enter on the chosen card', async () => {
    document.documentElement.dataset['motion'] = 'reduce'
    await mount()
    await startAll()
    const transporte = page.getByRole('radio', { name: 'Transporte' })
    const rede = page.getByRole('radio', { name: 'Rede' })
    await expect.element(page.getByRole('button', { name: 'Responder' })).toBeDisabled()

    // A click on the card's edge, away from its text, chooses it.
    await userEvent.click(transporte, { position: { x: 4, y: 28 } })
    await expect.element(transporte).toBeChecked()
    await expect.element(transporte).toHaveFocus()

    // The arrows move the keyboard without choosing; Space chooses; one tab stop for the group.
    await userEvent.keyboard('{ArrowUp}')
    await expect.element(rede).toHaveFocus()
    await expect.element(transporte).toBeChecked()
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    await expect.element(page.getByRole('radio', { name: 'Enlace' })).toHaveFocus()
    await userEvent.keyboard('{End}{ArrowUp}')
    await expect.element(rede).toHaveFocus()
    await userEvent.keyboard(' ')
    await expect.element(rede).toBeChecked()
    await expect.element(transporte).not.toBeChecked()
    const stops = [...document.querySelectorAll<HTMLElement>('.qz-option')].map((o) => o.tabIndex)
    expect(stops).toEqual([-1, 0, -1])

    // Enter on the chosen card answers: right, on the card itself and in words, and said aloud.
    await userEvent.keyboard('{Enter}')
    await expect.element(rede).toHaveAccessibleDescription('Sua resposta, certa')
    await expect.element(rede).toHaveAttribute('data-mark', 'right')
    await expect.element(rede).toHaveAttribute('aria-disabled', 'true')
    const live = document.querySelector('.qz-feedback-live')
    expect(live?.getAttribute('aria-live')).toBe('polite')
    expect(live?.textContent).toContain('Você acertou.')
    expect(live?.textContent).toContain('O IP é da camada de rede.')
    await expect.element(page.getByRole('button', { name: 'Próxima' })).toHaveFocus()

    // The round so far: one right, none wrong, two left, and the track says the same.
    const tally = page.getByRole('list').filter({ hasText: 'faltam' })
    await expect.element(tally).toMatchTextContent(/1 certa/u)
    await expect.element(tally).toMatchTextContent(/0 erradas/u)
    await expect.element(tally).toMatchTextContent(/2 faltam/u)
    const marks = [...document.querySelectorAll('.qz-track-part')].map((part) =>
      part.getAttribute('data-mark'),
    )
    expect(marks).toEqual(['right', 'open', 'open'])

    // A click on a card once the answer is out changes nothing (it is aria-disabled, which the
    // test's own click would wait on: the element's click is the pointer's).
    ;(page.getByRole('radio', { name: 'Enlace' }).element() as HTMLElement).click()
    await expect.element(page.getByRole('radio', { name: 'Enlace' })).not.toBeChecked()
  })

  it('shows a wrong answer on the cards: the one chosen, the right one, and the correction', async () => {
    document.documentElement.dataset['motion'] = 'reduce'
    await mount()
    await startAll()
    await userEvent.keyboard('a')
    await userEvent.click(page.getByRole('button', { name: 'Responder' }))

    const enlace = page.getByRole('radio', { name: 'Enlace' })
    await expect.element(enlace).toHaveAttribute('data-mark', 'wrong')
    await expect.element(enlace).toMatchTextContent(/Sua resposta$/u)
    await expect
      .element(page.getByRole('radio', { name: 'Rede' }))
      .toMatchTextContent(/Resposta certa/u)
    await expect
      .element(page.getByRole('radio', { name: 'Transporte' }))
      .not.toHaveAttribute('data-mark')
    expect(document.querySelector('.qz-feedback-live')?.textContent).toContain(
      'Você errou. Resposta: B.',
    )
    const tally = page.getByRole('list').filter({ hasText: 'faltam' })
    await expect.element(tally).toMatchTextContent(/0 certas/u)
    await expect.element(tally).toMatchTextContent(/1 errada/u)
  })

  it('keeps the hits to itself when the correction comes at the end', async () => {
    document.documentElement.dataset['motion'] = 'reduce'
    await mount()
    await userEvent.click(page.getByRole('checkbox', { name: 'Escolher Redes' }))
    await userEvent.click(page.getByRole('radio', { name: 'No fim' }))
    await userEvent.click(page.getByRole('button', { name: 'Começar (3 questões)' }))
    await userEvent.keyboard('a')
    await userEvent.keyboard('{Enter}')
    await expect.element(page.getByText('O UDP garante a entrega.')).toBeVisible()
    const tally = page.getByRole('list').filter({ hasText: 'faltam' })
    await expect.element(tally).toMatchTextContent(/1 respondida/u)
    await expect.element(tally).toMatchTextContent(/2 faltam/u)
    expect(tally.element().textContent).not.toMatch(/certa|errada/u)
    const marks = [...document.querySelectorAll('.qz-track-part')].map((part) =>
      part.getAttribute('data-mark'),
    )
    expect(marks).toEqual(['answered', 'open', 'open'])
  })

  it('chooses with the digits and the letters up to the fifth option', async () => {
    const session = await mount()
    await session
      .vaultFs()
      ?.write(
        'questions/Redes.md',
        '# Redes\n\n```quiz\nid: q-5\nquestion: Qual a porta do HTTPS?\noptions: ["21", "22", "80", "8080", "443"]\nanswer: 4\n```\n',
      )
    await expect.element(page.getByRole('checkbox', { name: 'Escolher Redes' })).toBeVisible()
    await expect.element(page.getByText('0 de 1 feita')).toBeVisible()
    await userEvent.click(page.getByRole('checkbox', { name: 'Escolher Redes' }))
    await userEvent.click(page.getByRole('button', { name: 'Começar (1 questão)' }))
    await expect.element(page.getByText('Qual a porta do HTTPS?')).toBeVisible()
    await userEvent.keyboard('5')
    await expect.element(page.getByRole('radio', { name: '443' })).toBeChecked()
    await userEvent.keyboard('d')
    await expect.element(page.getByRole('radio', { name: '8080' })).toBeChecked()
    await userEvent.keyboard('e')
    await expect.element(page.getByRole('radio', { name: '443' })).toBeChecked()
    await userEvent.keyboard('{Enter}')
    await expect.element(page.getByText('Você acertou.')).toBeVisible()
  })

  it('keeps a practice left in the middle and goes on from the same question', async () => {
    await mount()
    await startAll()
    await userEvent.keyboard('b')
    await userEvent.keyboard('{Enter}')
    await userEvent.keyboard('{Enter}')
    await expect.element(page.getByRole('progressbar')).toHaveAccessibleName('Questão 2 de 3')
    await userEvent.click(page.getByRole('button', { name: 'Sair da prática' }))

    const resume = page.getByText('Você parou na questão 2 de 3.')
    await expect.element(resume).toBeVisible()
    await userEvent.click(page.getByRole('button', { name: 'Continuar' }))
    await expect.element(page.getByText('O UDP garante a entrega.')).toBeVisible()
    await expect.element(page.getByRole('progressbar')).toHaveAccessibleName('Questão 2 de 3')
    // The round's numbers come back with it.
    const tally = page.getByRole('list').filter({ hasText: 'faltam' })
    await expect.element(tally).toMatchTextContent(/1 certa/u)
    await expect.element(tally).toMatchTextContent(/2 faltam/u)
  })

  it('moves a question to the trash and puts it back with Desfazer', async () => {
    const session = await mount()
    await userEvent.click(page.getByRole('link', { name: 'Redes' }))
    await expect.element(page.getByRole('heading', { level: 1, name: 'Redes' })).toBeVisible()
    await userEvent.click(page.getByRole('button', { name: 'Ações da questão 2' }))
    await userEvent.click(page.getByRole('menuitem', { name: 'Mover para a lixeira' }))
    await expect.element(page.getByText('O UDP garante a entrega.')).not.toBeInTheDocument()
    const fs = session.vaultFs()
    expect((await fs?.readText('questions/Redes.md'))?.text).not.toContain('id: q-2')

    await userEvent.click(page.getByRole('button', { name: 'Desfazer' }))
    await expect.element(page.getByText('O UDP garante a entrega.')).toBeVisible()
    expect((await fs?.readText('questions/Redes.md'))?.text).toBe(TOPIC)
  })
})

describe('Questões, a question changed elsewhere while it is being edited', () => {
  it('writes nothing over the change, however many times "Gravar alterações" is pressed', async () => {
    const session = await mount()
    const fs = session.vaultFs()
    if (fs === null) throw new Error('no vault')
    await userEvent.click(page.getByRole('link', { name: 'Redes' }))
    await userEvent.click(page.getByRole('button', { name: 'Ações da questão 1' }))
    await userEvent.click(page.getByRole('menuitem', { name: 'Editar questão' }))
    const statement = page.getByRole('textbox', { name: 'Enunciado' })
    await userEvent.fill(statement, 'Qual camada encaminha pacotes?')

    const elsewhere = TOPIC.replace('Qual camada roteia pacotes?', 'Que camada roteia pacotes?')
    await fs.write('questions/Redes.md', elsewhere)

    const apply = page.getByRole('button', { name: 'Gravar alterações' })
    await userEvent.click(apply)
    await expect.element(page.getByRole('alert')).toMatchTextContent(/mudou fora daqui/u)
    await userEvent.click(apply)
    await expect.element(apply).toBeEnabled()
    await expect.element(page.getByRole('alert')).toMatchTextContent(/mudou fora daqui/u)
    expect((await fs.readText('questions/Redes.md')).text).toBe(elsewhere)
  })
})

describe('Questões, a new topic made but its questions not written', () => {
  it('writes them to that topic on the next try, without making a second one', async () => {
    const session = await mount()
    const fs = session.vaultFs()
    if (fs === null) throw new Error('no vault')
    // The first write of questions to the new topic fails; the topic itself is made.
    const write = fs.write.bind(fs)
    let failures = 1
    fs.write = (path, data, options) => {
      if (path === 'questions/Cabide.md' && options?.ifUnchanged != null && failures-- > 0) {
        return Promise.reject(new Error('disk full'))
      }
      return write(path, data, options)
    }

    await userEvent.keyboard('{Control>}k{/Control}')
    await userEvent.keyboard('Importar questões')
    await userEvent.keyboard('{Enter}')
    await userEvent.fill(
      page.getByRole('textbox', { name: 'Resposta' }),
      '```quiz\nquestion: Um cabide é?\noptions: [Certo, Errado]\nanswer: 0\n```\n',
    )
    await userEvent.selectOptions(page.getByRole('combobox', { name: 'Gravar em' }), 'Novo tema…')
    await userEvent.fill(page.getByRole('textbox', { name: 'Nome do novo tema' }), 'Cabide')
    const save = page.getByRole('button', { name: 'Gravar 1 questão' })
    await userEvent.click(save)
    await expect.element(page.getByRole('alert')).toMatchTextContent(/Nada foi mudado/u)
    await userEvent.click(save)
    await expect.element(save).not.toBeInTheDocument()

    const names = (await fs.list('questions')).map((entry) => entry.path)
    expect(names.filter((path) => path.startsWith('questions/Cabide'))).toEqual([
      'questions/Cabide.md',
    ])
    expect((await fs.readText('questions/Cabide.md')).text).toContain('Um cabide é?')
  })
})

describe('Questões, Gerar com IA', () => {
  it('asks for the subject before making a request without one', async () => {
    await mount()
    await userEvent.keyboard('{Control>}k{/Control}')
    await userEvent.keyboard('Gerar questões')
    await userEvent.keyboard('{Enter}')
    await userEvent.selectOptions(page.getByRole('combobox', { name: 'Gravar em' }), 'Novo tema…')
    await expect.element(page.getByText('Escreva o assunto para montar o pedido.')).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Copiar pedido' })).toBeDisabled()
    expect(document.body.textContent).not.toContain('sobre: .')

    await userEvent.fill(page.getByRole('textbox', { name: 'Assunto' }), 'camadas do modelo OSI')
    await expect.element(page.getByRole('button', { name: 'Copiar pedido' })).toBeEnabled()
    expect(document.body.textContent).toContain('sobre: camadas do modelo OSI.')
  })
})

describe('Questões, a topic with blocks that cannot be read', () => {
  it('says how many in its row, and leads to the topic', async () => {
    const session = await mount()
    await session
      .vaultFs()
      ?.write(
        'questions/SO.md',
        '# SO\n\n```quiz\nid: q-so\nquestion: Sem opções\nanswer: 0\n```\n',
      )
    const problems = page.getByRole('link', { name: '1 questão com problema' })
    await expect.element(problems).toBeVisible()
    await expect
      .element(page.getByRole('link', { name: '1 questão com problema' }).nth(1))
      .not.toBeInTheDocument()
    await userEvent.click(problems)
    await expect.element(page.getByRole('heading', { level: 1, name: 'SO' })).toBeVisible()
  })
})
