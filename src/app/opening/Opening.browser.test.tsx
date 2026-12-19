import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { createMemoryPlatform } from '@/platform/memory/memory'
import { TooltipProvider } from '@/ui'
import { GUIDES_KEY, isOpeningShown } from '@/app/guides/guides'
import { APP_MODULES, startModules } from '@/app/modules'
import { probeModule } from '@/app/testing/probe-module'
import { TAB } from '@/ui/testing/keys'
import { Opening, type SaveChoice } from './Opening'
import type { OpeningChoice } from './opening-choice'
import { OPENING_KEY } from './opening-state'

let root: Root | undefined

afterEach(() => {
  root?.unmount()
  root = undefined
  document.body.replaceChildren()
  history.replaceState(null, '', location.pathname)
  delete document.documentElement.dataset['motion']
})

/** A save that keeps what it was given (and answers `ok`). */
function recorder(ok = true): { save: SaveChoice; saved: OpeningChoice[] } {
  const saved: OpeningChoice[] = []
  return {
    saved,
    save: (choice) => {
      saved.push({ field: choice.field, hidden: new Set(choice.hidden) })
      return Promise.resolve(ok)
    },
  }
}

function mount(
  local: ReturnType<typeof createMemoryPlatform>['local'],
  options: { hidden?: ReadonlySet<string>; save?: SaveChoice } = {},
): void {
  const container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  root.render(
    <TooltipProvider>
      <Opening
        local={local}
        save={options.save ?? recorder().save}
        {...(options.hidden === undefined ? {} : { hidden: options.hidden })}
      />
    </TooltipProvider>,
  )
}

async function pending() {
  const { local } = createMemoryPlatform()
  await local.set(OPENING_KEY, 'pending')
  return local
}

const field = () => page.getByRole('dialog', { name: 'O que você estuda?' })
const areas = () => page.getByRole('dialog', { name: 'Quais áreas você quer usar?' })
const balloons = () => page.getByRole('dialog', { name: 'Por onde quer começar?' })
const card = (name: string) => field().getByRole('button', { name: new RegExp(`^${name}`) })
const box = (name: string) => areas().getByRole('checkbox', { name, exact: true })

/** The areas of the second step and whether each is marked, in order. */
function marks(): [string | undefined, boolean, boolean][] {
  return [...document.querySelectorAll<HTMLInputElement>('.opening-area-box')].map((input) => [
    input.closest<HTMLElement>('.opening-area')?.dataset['area'],
    input.checked,
    input.disabled,
  ])
}

function balloonAreas(): (string | undefined)[] {
  return [...document.querySelectorAll<HTMLElement>('.opening-balloon')].map(
    (balloon) => balloon.dataset['area'],
  )
}

/** From the first step to the balloons, with every area left on. */
async function toBalloons(): Promise<void> {
  await card('Desenvolvimento de software').click()
  await areas().getByRole('button', { name: 'Continuar' }).click()
  await expect.element(balloons()).toBeVisible()
}

describe('Opening', () => {
  it('asks what the person studies, marks the areas by the answer, and keeps them', async () => {
    const local = await pending()
    const { save, saved } = recorder()
    mount(local, { save })

    await expect.element(field()).toBeVisible()
    expect(isOpeningShown()).toBe(true)
    const cards = [...document.querySelectorAll<HTMLElement>('.opening-field')]
    expect(cards.map((button) => button.textContent)).toEqual([
      'Estudos geraisEscola, faculdade, concurso ou o que você quiser aprender.',
      'Desenvolvimento de softwareProgramação, entrevistas técnicas e projetos.',
      'MedicinaFaculdade, residência e revisão de muito conteúdo.',
    ])

    await card('Medicina').click()
    await expect.element(areas()).toBeVisible()
    // The new step's title takes the keyboard.
    await expect.element(areas().getByRole('heading', { level: 2 })).toHaveFocus()
    expect(marks()).toEqual([
      ['home', true, true],
      ['tasks', true, false],
      ['review', true, false],
      ['notes', true, true],
      ['references', true, false],
      ['tracks', true, false],
      ['decks', true, false],
      ['readings', true, false],
      ['graph', true, false],
      ['boards', true, false],
      ['problems', false, false],
      ['questions', true, false],
      ['interview', false, false],
      ['blog', false, false],
    ])
    // Grouped as in the bar, each area with what it is for.
    await expect.element(areas().getByRole('group', { name: 'Biblioteca' })).toBeVisible()
    await expect
      .element(box('Grafo'))
      .toHaveAccessibleDescription('Veja como suas notas se ligam umas às outras.')
    await expect.element(box('Início')).toHaveAccessibleDescription('Sempre no app')
    await expect
      .element(areas())
      .toMatchTextContent('Dá para mudar depois em Configurações › Aparência › Áreas do app.')

    await box('Flashcards').click()
    await expect.element(box('Flashcards')).not.toBeChecked()
    expect(saved).toEqual([])
    await areas().getByRole('button', { name: 'Continuar' }).click()

    await expect.element(balloons()).toBeVisible()
    expect(saved).toEqual([
      { field: 'medicine', hidden: new Set(['problems', 'interview', 'blog', 'decks']) },
    ])
    await expect.element(balloons().getByRole('heading', { level: 2 })).toHaveFocus()
    expect(balloonAreas()).toEqual(['notes', 'references', 'tracks', 'tasks'])

    await balloons()
      .getByRole('button', { name: /^Roadmaps/ })
      .click()
    await expect.poll(() => location.hash).toBe('#/tracks')
    await expect.poll(() => isOpeningShown(), { timeout: 4000 }).toBe(false)
    await expect.element(balloons()).not.toBeInTheDocument()
    await expect.poll(() => local.get(OPENING_KEY)).toBe('done')
  })

  it('goes back keeping the marks made; another answer marks the areas again', async () => {
    mount(await pending())

    await card('Estudos gerais').click()
    await expect.element(areas()).toBeVisible()
    expect(
      marks()
        .filter(([, on]) => !on)
        .map(([area]) => area),
    ).toEqual(['graph', 'problems', 'interview', 'blog'])
    await box('Tarefas').click()
    await expect.element(box('Tarefas')).not.toBeChecked()

    await areas().getByRole('button', { name: 'Voltar' }).click()
    await expect.element(field()).toBeVisible()
    await expect.element(field().getByRole('heading', { level: 2 })).toHaveFocus()
    await expect.element(card('Estudos gerais')).toHaveAttribute('aria-current', 'true')

    // The same answer: the marks made stay.
    await card('Estudos gerais').click()
    await expect.element(box('Tarefas')).not.toBeChecked()
    await expect.element(box('Grafo')).not.toBeChecked()

    // Another answer: its own marks.
    await areas().getByRole('button', { name: 'Voltar' }).click()
    await card('Desenvolvimento de software').click()
    await expect.element(areas()).toBeVisible()
    expect(marks().every(([, on]) => on)).toBe(true)
  })

  it('Início and Notas cannot be unmarked', async () => {
    mount(await pending())
    await card('Medicina').click()
    await expect.element(box('Início')).toBeDisabled()
    await expect.element(box('Notas')).toBeDisabled()
    await expect.element(box('Notas')).toBeChecked()
  })

  it('Pular, at the first step or the second, goes to Início and keeps nothing', async () => {
    for (const at of ['field', 'areas'] as const) {
      const local = await pending()
      const { save, saved } = recorder()
      mount(local, { save })
      if (at === 'areas') await card('Medicina').click()
      const dialog = at === 'field' ? field() : areas()
      await expect.element(dialog).toBeVisible()
      await dialog.getByRole('button', { name: 'Pular' }).click()
      await expect.poll(() => isOpeningShown(), { timeout: 4000 }).toBe(false)
      expect(location.hash).toBe('')
      expect(saved).toEqual([])
      await expect.poll(() => local.get(OPENING_KEY)).toBe('done')
      root?.unmount()
      root = undefined
    }
  })

  it('closes with Esc and stays where it is', async () => {
    const local = await pending()
    const { save, saved } = recorder()
    mount(local, { save })

    await expect.element(field()).toBeVisible()
    await expect.element(field().getByRole('button', { name: 'Pular' })).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    await expect.element(field()).not.toBeInTheDocument()
    expect(location.hash).toBe('')
    expect(saved).toEqual([])
    await expect.poll(() => local.get(OPENING_KEY)).toBe('done')
    expect(isOpeningShown()).toBe(false)
  })

  it('moves between the cards with the arrows, and through the areas with Tab and Space', async () => {
    mount(await pending())
    await expect.element(field()).toBeVisible()
    card('Estudos gerais').element().focus()
    await userEvent.keyboard('{ArrowRight}')
    await expect.element(card('Desenvolvimento de software')).toHaveFocus()
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}')
    await expect.element(card('Medicina')).toHaveFocus()
    await userEvent.keyboard('{Home}')
    await expect.element(card('Estudos gerais')).toHaveFocus()
    await userEvent.keyboard('{End}{Enter}')

    await expect.element(areas().getByRole('heading', { level: 2 })).toHaveFocus()
    // Início is always on and out of the way: the first stop is the first area that can change.
    await userEvent.keyboard(TAB)
    await expect.element(box('Tarefas')).toHaveFocus()
    await userEvent.keyboard(' ')
    await expect.element(box('Tarefas')).not.toBeChecked()
  })

  it('shows every area as a balloon when the choice could not be kept', async () => {
    mount(await pending(), { save: recorder(false).save })
    await card('Medicina').click()
    await areas().getByRole('button', { name: 'Continuar' }).click()
    await expect.element(balloons()).toBeVisible()
    expect(balloonAreas()).toEqual([
      'notes',
      'references',
      'tracks',
      'decks',
      'problems',
      'tasks',
      'blog',
    ])
  })

  it('offers the areas as balloons in their order, each with what it is for', async () => {
    mount(await pending())
    await toBalloons()
    const shown = [...document.querySelectorAll<HTMLElement>('.opening-balloon')]
    expect(
      shown.map((balloon) => [
        balloon.dataset['area'],
        balloon.querySelector('.opening-name')?.textContent,
        balloon.querySelector('.opening-says')?.textContent,
      ]),
    ).toEqual([
      ['notes', 'Notas', 'Escreva e organize o que você aprende.'],
      [
        'references',
        'Fontes',
        'Fontes guarda os sites que ensinam bem, organizados por assunto: cursos, vídeos, livros e lugares para praticar.',
      ],
      ['tracks', 'Roadmaps', 'Desenhe o caminho do que quer aprender.'],
      ['decks', 'Flashcards', 'Memorize com cartões de pergunta e resposta.'],
      ['problems', 'Problemas', 'Pratique resolvendo exercícios de código.'],
      ['tasks', 'Tarefas', 'Anote o que precisa fazer e marque o que fez.'],
      ['blog', 'Blog', 'Conte em posts o que você aprendeu.'],
    ])
    // Each balloon draws its area's icon.
    expect(shown.every((balloon) => balloon.querySelector('.opening-name svg') !== null)).toBe(true)

    await balloons().getByRole('button', { name: /^Blog/ }).click()
    await expect.poll(() => location.hash).toBe('#/blog')
    await expect.poll(() => isOpeningShown(), { timeout: 4000 }).toBe(false)
  })

  it('puts a module’s balloon at the order it declares, with its text, and lists its area', async () => {
    const stop = startModules([...APP_MODULES, probeModule])
    try {
      mount(await pending())
      await card('Desenvolvimento de software').click()
      // A module the table does not know stays on.
      await expect.element(box('Sonda')).toBeChecked()
      await areas().getByRole('button', { name: 'Continuar' }).click()
      await expect.element(balloons().getByRole('button', { name: /^Sonda/ })).toBeVisible()
      expect(balloonAreas()).toEqual([
        'notes',
        'references',
        'tracks',
        'decks',
        'problems',
        'tasks',
        'sonda',
        'blog',
      ])
      await expect
        .element(balloons().getByRole('button', { name: /^Sonda/ }))
        .toHaveTextContent('SondaTeste cada parte do contrato.')
      await balloons()
        .getByRole('button', { name: /^Sonda/ })
        .click()
      await expect.poll(() => location.hash).toBe('#/sonda')
      await expect.poll(() => isOpeningShown(), { timeout: 4000 }).toBe(false)
    } finally {
      root?.unmount()
      root = undefined
      stop()
    }
  })

  it('waits on the guides: with them off nothing shows and the device still asks for it', async () => {
    const { local } = createMemoryPlatform()
    await local.set(OPENING_KEY, 'pending')
    await local.set(GUIDES_KEY, 'off')
    mount(local)
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(isOpeningShown()).toBe(false)
    expect(await local.get(OPENING_KEY)).toBe('pending')
  })

  it('offers no area hidden from the navigation', async () => {
    mount(await pending(), { hidden: new Set(['decks', 'blog']) })
    await toBalloons()
    await expect.element(balloons().getByRole('button', { name: /^Roadmaps/ })).toBeVisible()
    await expect
      .element(balloons().getByRole('button', { name: /^Flashcards/ }))
      .not.toBeInTheDocument()
    await expect.element(balloons().getByRole('button', { name: /^Blog/ })).not.toBeInTheDocument()
  })

  it('under reduced motion every step is there at once, and the keyboard follows', async () => {
    document.documentElement.dataset['motion'] = 'reduce'
    mount(await pending())
    await expect.element(field()).toBeVisible()
    expect(document.querySelector<HTMLElement>('.opening-scene')?.dataset['play']).toBe('still')
    // Once the cards are in (at once here), the keyboard is on the first one.
    await expect.element(card('Estudos gerais')).toHaveFocus()
    await card('Medicina').click()
    await expect.element(areas().getByRole('heading', { level: 2 })).toHaveFocus()
    await areas().getByRole('button', { name: 'Continuar' }).click()
    await expect.element(balloons().getByRole('heading', { level: 2 })).toHaveFocus()
    await balloons().getByRole('button', { name: 'Explorar sozinho' }).click()
    await expect.poll(() => isOpeningShown(), { timeout: 4000 }).toBe(false)
  })
})
