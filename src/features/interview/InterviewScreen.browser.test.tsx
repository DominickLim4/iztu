import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { createMemoryPlatform } from '@/platform/memory/memory'
import { createRunner } from '@/runner'
import { SessionProvider, createSession, type Session } from '@/session'
import { TooltipProvider } from '@/ui'
import { createIndex, createMemoryIndexCache, createVault } from '@/vault'
import { interviewSessionSchema, type InterviewSessionData } from '@/vault/contrib/interview-format'
import { BANK } from './bank'
import { bankChallenge, bankQuestion, seededRandom } from './engine/draw'
import { advance, answer, choose, startRun, type Run } from './engine/run'
import { InterviewScreen } from './InterviewScreen'
import type { InterviewServices } from './services'
import type { StoredRun } from './stored'

// The training's screen over a real vault session and the app's real runner: the first screen and
// its plan, a question answered by keyboard, pausing (the stage hidden, the clock still), the
// challenge run in the isolated runner and handed in, the result with the reference solution, the
// end by the time on a controlled clock, and what is kept when the screen is left.

const runner = createRunner()
let root: Root | undefined
let session: Session | undefined
let host: HTMLElement | undefined

afterEach(() => {
  root?.unmount()
  root = undefined
  session?.dispose()
  session = undefined
  // Only what the test mounted: the runner keeps its sandboxed frame in the page between tests.
  host?.remove()
  host = undefined
  for (const portal of document.querySelectorAll('[data-radix-portal]')) portal.remove()
})

interface Fake {
  services: InterviewServices
  saved: unknown[]
  recorded: InterviewSessionData[]
  clock: { now: number }
}

function fake(stored: StoredRun | null = null, now = Date.UTC(2026, 11, 14, 10)): Fake {
  const saved: unknown[] = []
  const recorded: InterviewSessionData[] = []
  const clock = { now }
  let kept: unknown = stored
  let choice: unknown = null
  const services: InterviewServices = {
    run: {
      load: () => Promise.resolve(kept),
      save: (value) => {
        kept = value
        saved.push(value)
        return Promise.resolve()
      },
      clear: () => {
        kept = null
        return Promise.resolve()
      },
    },
    choice: {
      load: () => Promise.resolve(choice),
      save: (value) => {
        choice = value
        return Promise.resolve()
      },
      clear: () => Promise.resolve(),
    },
    record: (data) => {
      recorded.push(data)
      return Promise.resolve({ status: 'written' })
    },
    announce: () => undefined,
    now: () => clock.now,
    random: () => seededRandom(7),
    runCode: (request, options) => runner.run(request, options),
    prepare: () => undefined,
    goStart: () => undefined,
  }
  return { services, saved, recorded, clock }
}

async function mount(services: InterviewServices): Promise<void> {
  const platform = createMemoryPlatform()
  const fs = await platform.restoreVault()
  if (fs === null) throw new Error('the memory platform always has a vault')
  await createVault(fs)
  const current = createSession(platform, {
    save: () => undefined,
    createIndex: (vault) => createIndex(vault.fs, vault.info.vaultId, createMemoryIndexCache()),
  })
  session = current
  await current.open()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  root.render(
    <SessionProvider session={current} storage={platform.storage}>
      <TooltipProvider>
        <InterviewScreen location={{ view: 'start' }} services={services} />
      </TooltipProvider>
    </SessionProvider>,
  )
}

function firstChallenge() {
  const [first] = BANK.challenges
  if (first === undefined) throw new Error('the bank has challenges')
  return first
}

/** A training of the bank's first three questions, answered, now at its challenge. */
function atChallenge(now: number, code: (solution: string) => string): StoredRun {
  let run: Run = startRun({
    mode: 'training',
    choice: {
      difficulty: 'easy',
      lang: 'js',
      size: 3,
      vaultQuestions: false,
      vaultProblems: false,
    },
    questions: BANK.questions.slice(0, 3).map(bankQuestion),
    challenge: bankChallenge(firstChallenge(), 'js'),
    now: now - 60_000,
  })
  for (let at = 0; at < 3; at++) {
    run = advance(answer(choose(run, 0)), now - 50_000 + at * 10_000)
  }
  const stage = run.stages[3]
  if (stage?.kind !== 'challenge') throw new Error('the fourth stage is the challenge')
  run = {
    ...run,
    stages: run.stages.map((item, at) =>
      at === 3 ? { ...stage, code: code(stage.challenge.solution ?? '') } : item,
    ),
  }
  return { v: 1, run, beat: now, recorded: false }
}

describe('the first screen', () => {
  it('shows the plan of the training as it is chosen, and starts it', async () => {
    const { services } = fake()
    await mount(services)

    await expect
      .element(page.getByRole('heading', { level: 1, name: 'Treino para entrevistas' }))
      .toBeVisible()
    await page.getByRole('radio', { name: 'Difícil' }).click()
    await page.getByRole('radio', { name: 'Python' }).click()
    const size = page.getByRole('slider', { name: 'Perguntas' })
    await expect.element(size).toHaveAttribute('aria-valuetext', '5 perguntas')
    ;(size.element() as HTMLInputElement).focus()
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}')
    await expect.element(size).toHaveAttribute('aria-valuetext', '3 perguntas')
    // 3 × 2,5 min + 35 min for a hard challenge.
    await expect.element(page.getByText('3 perguntas e um desafio · 43 min')).toBeVisible()
    await expect
      .element(page.getByText('Os treinos feitos aparecem aqui, com acertos e tempo.'))
      .toBeVisible()

    await page.getByRole('button', { name: 'Começar o treino' }).click()
    await expect.element(page.getByRole('timer')).toHaveTextContent('42:30')
    await expect
      .element(page.getByRole('progressbar', { name: '0 de 4 etapas feitas' }))
      .toBeVisible()
  })
})

describe('a training under way', () => {
  it('answers by keyboard, shows the verdict on the cards, and goes on with Enter', async () => {
    const { services } = fake()
    await mount(services)
    await page.getByRole('button', { name: 'Começar o treino' }).click()

    await expect.poll(() => document.activeElement?.className).toBe('iv-question-text')
    const first = document.activeElement?.textContent
    await userEvent.keyboard('1')
    const options = page.getByRole('radio')
    await expect.element(options.first()).toHaveAttribute('aria-checked', 'true')
    await userEvent.keyboard('{Enter}')
    await expect.element(page.getByText(/^(Certo\.|Errado\. A (certa|resposta) é)/u)).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Próxima' })).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await expect.poll(() => document.activeElement?.className).toBe('iv-question-text')
    expect(document.activeElement?.textContent).not.toBe(first)
    await expect
      .element(page.getByRole('progressbar', { name: '1 de 6 etapas feitas' }))
      .toBeVisible()
  })

  it('pauses: the clock stands still, the question is hidden, and Continuar brings it back', async () => {
    const { services, clock, saved } = fake()
    await mount(services)
    await page.getByRole('button', { name: 'Começar o treino' }).click()
    await expect.element(page.getByRole('timer')).toHaveTextContent('35:00')
    clock.now += 61_000
    await expect.element(page.getByRole('timer')).toHaveTextContent('33:59')

    await page.getByRole('button', { name: 'Pausar' }).click()
    await expect.element(page.getByRole('button', { name: 'Continuar' })).toHaveFocus()
    await expect.element(page.getByText('Treino pausado')).toBeVisible()
    expect(document.querySelector('.iv-question')?.closest('[hidden]')).not.toBeNull()
    clock.now += 600_000
    await new Promise((resolve) => setTimeout(resolve, 400))
    await expect.element(page.getByRole('timer')).toHaveTextContent('33:59')
    // Kept on the device, paused.
    await expect.poll(() => (saved.at(-1) as StoredRun | undefined)?.run.clock.since).toBeNull()

    await page.getByRole('button', { name: 'Continuar' }).click()
    await expect.element(page.getByRole('radio').first()).toBeVisible()
    clock.now += 1000
    await expect.element(page.getByRole('timer')).toHaveTextContent('33:58')
  })

  it('pauses the training when the screen is left', async () => {
    const { services, saved } = fake()
    await mount(services)
    await page.getByRole('button', { name: 'Começar o treino' }).click()
    await expect.element(page.getByRole('timer')).toBeVisible()
    root?.unmount()
    root = undefined
    const last = saved.at(-1) as StoredRun | undefined
    expect(last?.run.ended).toBeNull()
    expect(last?.run.clock.since).toBeNull()
  })
})

describe('the challenge and the result', () => {
  it('runs the cases in the real runner, hands in, and shows the result with the reference solution', async () => {
    const now = Date.UTC(2026, 11, 14, 10)
    const { services, recorded } = fake(
      atChallenge(now, (solution) => solution),
      now,
    )
    await mount(services)
    // Kept running when it was left: it comes back paused where it was last seen.
    await page.getByRole('button', { name: 'Continuar' }).click()

    await expect
      .element(page.getByRole('heading', { level: 2, name: firstChallenge().title }))
      .toBeVisible()
    await page.getByRole('button', { name: 'Executar testes' }).click()
    const total = firstChallenge().cases.length
    await expect
      .element(page.getByText(`Todos os ${String(total)} casos passaram.`), { timeout: 30_000 })
      .toBeVisible()
    await page.getByRole('button', { name: 'Entregar' }).click()

    await expect
      .element(page.getByRole('heading', { level: 1, name: 'Treino concluído' }))
      .toBeVisible()
    await expect.element(page.getByText(`${String(total)} de ${String(total)} casos`)).toBeVisible()
    await expect.element(page.getByRole('heading', { name: 'Solução de referência' })).toBeVisible()
    await expect.poll(() => recorded.length).toBe(1)
    const [data] = recorded
    expect(interviewSessionSchema.safeParse(data).success).toBe(true)
    expect(data?.ended).toBe('done')
    expect(data?.challenge).toMatchObject({ passed: total, total })
    // Written once, even as the screen goes on.
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(recorded).toHaveLength(1)
  })

  it('hands in code that fails some cases: the result counts what passed', async () => {
    const now = Date.UTC(2026, 11, 14, 10)
    const { services, recorded } = fake(
      atChallenge(now, () => `function ${firstChallenge().entry}() {\n  return 0\n}\n`),
      now,
    )
    await mount(services)
    await page.getByRole('button', { name: 'Continuar' }).click()
    // "Entregar" runs the cases first when the code was never run.
    await page.getByRole('button', { name: 'Entregar' }).click()
    await expect
      .element(page.getByRole('heading', { level: 1, name: 'Treino concluído' }), {
        timeout: 30_000,
      })
      .toBeVisible()
    await expect.poll(() => recorded.length).toBe(1)
    expect(recorded[0]?.challenge?.passed).toBeLessThan(firstChallenge().cases.length)
  })

  it('ends by the time with what was done, on a controlled clock', async () => {
    const now = Date.UTC(2026, 11, 14, 10)
    const { services, recorded, clock } = fake(
      atChallenge(now, (solution) => solution),
      now,
    )
    await mount(services)
    await page.getByRole('button', { name: 'Continuar' }).click()
    await expect.element(page.getByRole('timer')).toBeVisible()
    const stored = atChallenge(now, (solution) => solution)
    clock.now += stored.run.clock.limitMs

    await expect
      .element(page.getByRole('heading', { level: 1, name: 'O tempo acabou' }))
      .toBeVisible()
    await expect.poll(() => recorded.length).toBe(1)
    expect(recorded[0]?.ended).toBe('time')
    expect(recorded[0]?.spentMs).toBe(stored.run.clock.limitMs)
    // The challenge was reached and never run: no case counts.
    expect(recorded[0]?.challenge?.passed).toBe(0)
  })
})
