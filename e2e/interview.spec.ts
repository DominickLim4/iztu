import type { Page } from '@playwright/test'
import {
  expect,
  openVaultId,
  readDeviceValue,
  test,
  vaultFiles,
  type AppFixture,
} from './app/fixtures'
import { CHALLENGES } from '@/features/interview/bank/challenges'

// Entrevistas in the built app: a whole training (choose, answer three questions by keyboard, the
// coding challenge run in the real runner and handed in, the result with the reference solution),
// what a reload keeps (the result, then the history read from the log, where the training is one
// 'interview.session' event and nothing was written in the vault), the misses in Revisão; and a
// training whose time runs out on a controlled clock.

const greeting = /^Bo(m dia|a tarde|a noite)\./

/** The bank's own reference solution in JavaScript, found by the challenge's title. */
function referenceSolution(title: string): string {
  const challenge = CHALLENGES.find((one) => one.title === title)
  if (challenge === undefined) throw new Error(`no challenge titled "${title}"`)
  return challenge.solution.js.trimEnd()
}

/**
 * Replaces the editor's text with `text`, typed line by line. The editor indents each new line by
 * itself, so a line is typed without its own leading spaces; JavaScript does not mind the indent,
 * and no easy challenge's solution has text spanning lines. (A synthetic paste would keep the
 * indent, but Firefox drops the data of a paste event made by a script.)
 */
async function typeIntoEditor(page: Page, text: string): Promise<void> {
  const lines = text.split('\n')
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Backspace')
  for (const [at, line] of lines.entries()) {
    if (at > 0) await page.keyboard.press('Enter')
    const typed = line.trimStart()
    if (typed !== '') await page.keyboard.insertText(typed)
  }
  await expect(page.locator('.cm-line')).toHaveCount(lines.length)
}

async function createVault(app: AppFixture): Promise<Page> {
  const { page } = app
  await app.open()
  await page.getByRole('button', { name: 'Começar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: greeting })).toBeVisible()
  return page
}

/** Every file of the vault but the event log's, with its text. */
async function filesOutsideLog(page: Page): Promise<Record<string, string>> {
  return Object.fromEntries(
    Object.entries(await vaultFiles(page)).filter(([path]) => !path.startsWith('.studydom/log/')),
  )
}

async function goToInterview(page: Page): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: 'Entrevistas' })
    .click()
  await expect(
    page.getByRole('heading', { level: 1, name: 'Treino para entrevistas' }),
  ).toBeVisible()
}

/** Easy, JavaScript, three questions; the plan says so. */
async function chooseSmallTraining(page: Page): Promise<void> {
  await page.getByRole('radio', { name: 'Fácil' }).click()
  await page.getByRole('radio', { name: 'JavaScript' }).click()
  const size = page.getByRole('slider', { name: 'Perguntas' })
  await size.focus()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect(size).toHaveAttribute('aria-valuetext', '3 perguntas')
  // 3 × 1,5 min + 15 min for an easy challenge.
  await expect(page.getByText('3 perguntas e um desafio · 20 min')).toBeVisible()
}

test.describe('interview training', () => {
  test('a whole training, its result, and its history after a reload', async ({ app }) => {
    test.setTimeout(120_000)
    const page = await createVault(app)
    await goToInterview(page)
    const before = await filesOutsideLog(page)
    await expect(
      page.getByText('Os treinos feitos aparecem aqui, com acertos e tempo.'),
    ).toBeVisible()
    await chooseSmallTraining(page)
    await page.getByRole('button', { name: 'Começar o treino' }).click()
    await expect(page.getByRole('timer')).toHaveText('19:30')

    let wrong = 0
    for (let at = 1; at <= 3; at++) {
      await expect(page.locator('.iv-run-count')).toHaveText(`${String(at)}/4`)
      await expect(page.locator('.iv-question-text'), `question ${String(at)}`).toBeFocused()
      await page.keyboard.press('1')
      await expect(page.getByRole('radio').first()).toHaveAttribute('aria-checked', 'true')
      await page.keyboard.press('Enter')
      const verdict = page.locator('.iv-verdict')
      await expect(verdict).toHaveText(/^(Certo\.|Errado\.)/u)
      if ((await verdict.textContent())?.startsWith('Errado') === true) wrong++
      await page.keyboard.press('Enter')
    }

    const title = page.locator('.iv-challenge-title')
    await expect(title).toBeFocused()
    const name = (await title.textContent()) ?? ''
    await typeIntoEditor(page, referenceSolution(name))
    await page.getByRole('button', { name: 'Executar testes' }).click()
    await expect(page.locator('.iv-report-count')).toHaveText(/^Todos os \d+ casos passaram\.$/u)
    await page.getByRole('button', { name: 'Entregar' }).click()

    await expect(page.getByRole('heading', { level: 1, name: 'Treino concluído' })).toBeVisible()
    await expect(page.locator('.iv-score')).toContainText(`${String(3 - wrong)}/3`)
    await expect(page.getByRole('heading', { name: 'Solução de referência' })).toBeVisible()
    await expect(page.locator('.iv-stage-time')).toHaveCount(4)

    // The training is one event of the log, and the vault has no file of it.
    await expect
      .poll(
        async () =>
          Object.entries(await vaultFiles(page)).filter(([path, text]) =>
            path.startsWith('.studydom/log/') ? text.includes('"kind":"interview.session"') : false,
          ).length,
      )
      .toBe(1)
    expect(await filesOutsideLog(page)).toEqual(before)

    // A reload keeps the result where it was (once the device has it); "Novo treino" shows the
    // history from the log.
    const key = `interview-run:${await openVaultId(page)}`
    await expect
      .poll(async () => {
        const kept = (await readDeviceValue(page, key)) as
          { recorded?: boolean; run?: { ended?: unknown } } | undefined
        return JSON.stringify([kept?.run?.ended, kept?.recorded])
      })
      .toBe('["done",true]')
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Treino concluído' })).toBeVisible()
    await page.getByRole('button', { name: 'Novo treino' }).click()
    await expect(
      page.getByRole('heading', { level: 1, name: 'Treino para entrevistas' }),
    ).toBeVisible()
    const history = page.locator('.iv-history-item')
    await expect(history).toHaveCount(1)
    await expect(history).toContainText('Fácil · JavaScript')
    await page.reload()
    await expect(page.locator('.iv-history-item')).toHaveCount(1)
    // The choices made stay on the device.
    await expect(page.getByRole('slider', { name: 'Perguntas' })).toHaveAttribute(
      'aria-valuetext',
      '3 perguntas',
    )

    if (wrong > 0) {
      await expect(page.getByRole('button', { name: 'Rever erros' })).toBeVisible()
      await page
        .getByRole('navigation', { name: 'Principal' })
        .getByRole('link', { name: 'Revisão' })
        .click()
      const group = page.locator('.rev-revisit')
      await expect(group).toContainText('Do treino para entrevistas')
      await group.getByRole('link', { name: 'Rever no treino' }).click()
      // A round of the misses, without a challenge.
      await expect(page.locator('.iv-run-count')).toHaveText(`1/${String(wrong)}`)
    }
  })

  test('the time runs out: the training ends with what was done', async ({ app }) => {
    test.setTimeout(90_000)
    const { page } = app
    await page.clock.install({ time: new Date('2026-12-14T10:00:00') })
    await createVault(app)
    await goToInterview(page)
    await chooseSmallTraining(page)
    await page.getByRole('button', { name: 'Começar o treino' }).click()
    await expect(page.getByRole('timer')).toHaveText('19:30')
    await page.keyboard.press('1')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    await expect(page.locator('.iv-run-count')).toHaveText('2/4')

    await page.clock.fastForward('20:00')
    await expect(page.getByRole('heading', { level: 1, name: 'O tempo acabou' })).toBeVisible()
    await expect(page.locator('.iv-stage-time[data-state="open"]')).toHaveCount(2)
    await expect(page.getByText('não chegou ao desafio')).toBeVisible()
    await page.getByRole('button', { name: 'Novo treino' }).click()
    await expect(page.locator('.iv-history-item')).toContainText('tempo esgotado')
  })
})
