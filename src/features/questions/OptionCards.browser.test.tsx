import { useState, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import '@/ui'
import { toggleChoice, type QuestionContent } from './data'
import { OptionCards } from './OptionCards'
import './questions.css'

// The options of a question as cards, alone: several right ones make a group of checkboxes (each
// card a tab stop, Space toggles, Enter on a chosen card answers); certo/errado shows the verdict
// on the two cards, in words as well as colour, with nothing moving under reduced motion.

let root: Root | undefined

afterEach(() => {
  root?.unmount()
  root = undefined
  document.body.replaceChildren()
  delete document.documentElement.dataset['motion']
})

function Harness({
  content,
  shown = false,
  initial = [],
  onAnswer,
}: {
  content: QuestionContent
  shown?: boolean
  initial?: number[]
  onAnswer: () => void
}) {
  const [chosen, setChosen] = useState<number[]>(initial)
  return (
    <>
      <p id="statement">{content.question}</p>
      <OptionCards
        content={content}
        chosen={chosen}
        shown={shown}
        truefalse={content.options.length === 2 && content.options[0] === 'Certo'}
        labelledBy="statement"
        onChoose={(index) => {
          setChosen((previous) => toggleChoice(content, previous, index))
        }}
        onAnswer={onAnswer}
      />
    </>
  )
}

function render(element: ReactNode): void {
  const container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  root.render(element)
}

const MANY: QuestionContent = {
  question: 'Quais são de transporte?',
  options: ['TCP', 'IP', 'UDP'],
  answer: [0, 2],
}

describe('OptionCards', () => {
  it('makes several right options a group of checkboxes, each a tab stop', async () => {
    let answered = 0
    render(
      <Harness
        content={MANY}
        onAnswer={() => {
          answered++
        }}
      />,
    )
    const group = page.getByRole('group', { name: 'Quais são de transporte?' })
    await expect.element(group).toBeVisible()
    expect(group.getByRole('checkbox').elements()).toHaveLength(3)
    const stops = [...document.querySelectorAll<HTMLElement>('.qz-option')].map((o) => o.tabIndex)
    expect(stops).toEqual([0, 0, 0])

    const tcp = page.getByRole('checkbox', { name: 'TCP' })
    const udp = page.getByRole('checkbox', { name: 'UDP' })
    ;(tcp.element() as HTMLElement).focus()
    await userEvent.keyboard(' ')
    await expect.element(tcp).toBeChecked()
    // The arrows move between the cards here too.
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    await expect.element(udp).toHaveFocus()
    // Enter on a card not chosen chooses it; on a chosen one it answers.
    await userEvent.keyboard('{Enter}')
    await expect.element(udp).toBeChecked()
    expect(answered).toBe(0)
    await userEvent.keyboard('{Enter}')
    expect(answered).toBe(1)
    // Space takes a choice back.
    await userEvent.keyboard(' ')
    await expect.element(udp).not.toBeChecked()
  })

  it('shows certo/errado as two cards that say what each one was once the answer is out', async () => {
    document.documentElement.dataset['motion'] = 'reduce'
    render(
      <Harness
        content={{
          question: 'O UDP garante a entrega.',
          options: ['Certo', 'Errado'],
          answer: [1],
        }}
        shown
        initial={[0]}
        onAnswer={() => undefined}
      />,
    )
    const certo = page.getByRole('radio', { name: 'Certo' })
    const errado = page.getByRole('radio', { name: 'Errado' })
    await expect.element(certo).toHaveAccessibleDescription('Sua resposta')
    await expect.element(errado).toHaveAccessibleDescription('Resposta certa')
    await expect.element(certo).toHaveAttribute('aria-disabled', 'true')
    // An icon and words, not only colour.
    expect(certo.element().querySelector('svg')).not.toBeNull()
    expect(errado.element().querySelector('svg')).not.toBeNull()
    // Nothing shakes or swells under reduced motion.
    expect(getComputedStyle(certo.element()).animationName).toBe('none')
    expect(getComputedStyle(errado.element()).animationName).toBe('none')
  })

  it('shakes the wrong card chosen and swells the right one when motion is on', async () => {
    render(
      <Harness
        content={{ question: 'Qual?', options: ['A', 'B'], answer: [1] }}
        shown
        initial={[0]}
        onAnswer={() => undefined}
      />,
    )
    await expect.element(page.getByRole('radio', { name: 'A' })).toBeVisible()
    const cards = [...document.querySelectorAll<HTMLElement>('.qz-option')]
    expect(cards.map((card) => getComputedStyle(card).animationName)).toEqual([
      'qz-wrong',
      'qz-right',
    ])
  })
})
