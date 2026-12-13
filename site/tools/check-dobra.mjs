/** Test the study card and the mobile navigation on the actual GitHub Pages build. */
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { serve } from './serve.mjs'

const { server, url, origin } = await serve()
const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce', colorScheme: 'light' })
    const external = new Set()
    page.on('request', (request) => {
      const target = new URL(request.url())
      if (target.protocol.startsWith('http') && target.origin !== origin) external.add(target.origin)
    })
    await page.goto(url)
    const preview = page.locator('.window img')
    assert.ok(await preview.isVisible(), 'A tela do app deve estar visível')
    assert.ok((await preview.boundingBox()).y < 844, 'A tela precisa começar na primeira dobra')
    assert.ok(await preview.evaluate((img) => img.decode().then(() => img.naturalWidth > 0)))
    const mode = page.getByRole('button', { name: 'Modo escuro' })
    const currentShot = () => preview.evaluate(async img => {
      await img.decode()
      return img.currentSrc
    })
    assert.equal(await mode.getAttribute('aria-pressed'), 'false')
    const screen = width === 390 ? '/celular-nota--dobra.' : '/notas-editor--dobra.'
    assert.ok((await currentShot()).includes(screen))
    await mode.focus()
    await page.keyboard.press('Enter')
    assert.equal(await mode.getAttribute('aria-pressed'), 'true')
    assert.ok(await mode.evaluate(el => document.activeElement === el))
    assert.match(await currentShot(), /--dobra-noturna\./)
    assert.ok(await page.locator('#tema-dobra-noturna').isChecked())
    await page.goto(url + 'precos/')
    assert.equal(await mode.getAttribute('aria-pressed'), 'true')
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'dark')
    await page.goto(url)
    await mode.focus()
    await page.keyboard.press('Space')
    assert.equal(await mode.getAttribute('aria-pressed'), 'false')
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.reload()
    assert.equal(await mode.getAttribute('aria-pressed'), 'false')
    assert.match(await currentShot(), /--dobra\./)
    const card = page.getByRole('button', { name: 'Mostrar resposta' })
    assert.equal(await card.count(), 1, 'A pergunta precisa de um botão para mostrar a resposta')
    await card.focus()
    await page.keyboard.press('Space')
    const back = page.getByRole('button', { name: 'Voltar à pergunta' })
    assert.equal(await back.getAttribute('aria-expanded'), 'true')
    assert.ok(await page.getByText(/1, 6 e 14/).first().isVisible())
    assert.ok(await back.evaluate((button) => document.activeElement === button))
    const motion = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.product *, .fan *, .day__thumb, .day__shot, .folder g'))
        .filter((el) => getComputedStyle(el).animationName !== 'none')
        .map((el) => getComputedStyle(el).animationName),
    )
    assert.deepEqual(motion, [], 'O movimento reduzido deve manter o cartão e os exemplos estáticos')
    await page.keyboard.press('Enter')
    assert.equal(await card.getAttribute('aria-expanded'), 'false')
    assert.ok(!(await page.getByText(/1, 6 e 14/).first().isVisible()))
    if (width === 390) {
      const menu = page.getByRole('button', { name: 'Abrir menu' })
      await menu.focus()
      await page.keyboard.press('Enter')
      const dialog = page.getByRole('dialog')
      assert.ok(await dialog.isVisible())
      assert.ok(await dialog.evaluate((el) => el.contains(document.activeElement)))
      await page.keyboard.press('Escape')
      assert.ok(!(await dialog.isVisible()))
      assert.ok(await menu.evaluate((el) => document.activeElement === el))
    }
    assert.deepEqual([...external], [], 'A apresentação deve funcionar sem requisições externas')
    await page.close()
    console.log('Tema, capturas, cartão, foco e recursos locais conferidos em ' + width + ' px.')
  }
} finally {
  await browser.close()
  server.close()
}
