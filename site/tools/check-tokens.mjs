/** All semantic colours, including states that aren't currently on a marketing page. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../../brand/tokens.css', import.meta.url), 'utf8')
assert.ok(css.includes('light-dark('), 'Falta a paleta escura')
const roles = ['ink', 'muted', 'success', 'warning', 'error', 'info', 'focus']
const surfaces = ['bg', 'field', 'field-2', 'primary', 'secondary']

function luminance(hex) {
  assert.match(hex, /^#[\da-f]{6}$/i)
  const [r, g, b] = hex.slice(1).match(/../g).map((pair) => {
    const c = Number.parseInt(pair, 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

for (const name of ['claro', 'escuro']) {
  const source = css.replace(/light-dark\(([^,]+), (.+)\);/g, name === 'claro' ? '$1;' : '$2;')
  const tokens = new Map([...source.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, role, value]) => [role, value]))
  function resolve(role) {
    const value = tokens.get(role)
    assert.ok(value, 'Token ausente ' + role)
    const alias = /^var\(--([\w-]+)\)$/.exec(value)
    return alias ? resolve(alias[1]) : value
  }
  function check(text, bg) {
    const [hi, lo] = [text, bg].map((role) => luminance(resolve(role))).sort((a, b) => b - a)
    const ratio = (hi + 0.05) / (lo + 0.05)
    assert.ok(ratio >= 4.5, name + ' ' + text + '/' + bg + ' ' + ratio)
    return ratio.toFixed(2)
  }
  for (const role of roles) console.log(name, role, resolve(role), surfaces.map((bg) => check(role, bg)).join(' '))
  for (const state of ['accent', 'accent-hover', 'accent-pressed']) {
    check('on-accent', state)
    check('close-on-accent', 'close-' + state)
  }
  for (const role of ['close-ink', 'close-muted', 'close-focus']) check(role, 'close-bg')
  for (const bg of ['sky', 'paper', 'gold', 'sand']) check('black', bg)
  check('berry', 'sky')
  check('berry', 'paper')
}
