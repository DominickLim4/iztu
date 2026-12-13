import type { DiagnosticFacts, DiagnosticId, DiagnosticResult } from '@/platform/types'
import { formatBytes, formatDateTime } from './format'

// What Diagnóstico do aparelho shows of each measure, in words: a name, one or more short lines,
// and, when it failed, the browser's own error as the detail. Every fact may be missing (an older
// engine, a measure cut by its deadline); then the line says so instead of showing a hole.

export const diagnosticLabels: Record<DiagnosticId, string> = {
  env: 'Aparelho e navegador',
  'storage.persisted': 'Dados persistentes, antes de pedir',
  'storage.persist': 'Pedido de dados persistentes',
  'storage.estimate': 'Espaço do site',
  opfs: 'Arquivos do app (OPFS)',
  idb: 'Banco do navegador (IndexedDB)',
  'crypto.primitives': 'Criptografia',
  'crypto.key-kept': 'Chave de teste guardada',
  pbkdf2: 'Velocidade (PBKDF2)',
  argon2: 'Chave da senha (Argon2id)',
  sw: 'Uso offline (service worker)',
}

export interface ReadableResult {
  failed: boolean
  lines: string[]
  /** The browser's error, as it said it; or a technical line kept apart from the words. */
  detail?: string
}

const integer = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })
const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

const text = (facts: DiagnosticFacts, name: string): string | null => {
  const value = facts[name]
  return typeof value === 'string' && value !== '' ? value : null
}
const number = (facts: DiagnosticFacts, name: string): number | null => {
  const value = facts[name]
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}
const flag = (facts: DiagnosticFacts, name: string): boolean | null => {
  const value = facts[name]
  return typeof value === 'boolean' ? value : null
}
const ms = (value: number | null) =>
  value === null ? 'sem tempo medido' : `${integer.format(value)} ms`
const yesNo = (value: boolean | null) => (value === null ? 'não informado' : value ? 'sim' : 'não')

/** The browser's main name and version from its brands ("Google Chrome/140, Chromium/140, …"). */
function mainBrand(brands: string): string | null {
  const named = brands
    .split(', ')
    .map((entry) => {
      const cut = entry.lastIndexOf('/')
      return cut < 0
        ? { brand: entry, version: '' }
        : { brand: entry.slice(0, cut), version: entry.slice(cut + 1) }
    })
    .filter(({ brand }) => !/not.?a.?brand/i.test(brand))
  const best = named.find(({ brand }) => brand !== 'Chromium') ?? named[0]
  if (best === undefined) return null
  return best.version === ''
    ? best.brand
    : `${best.brand} ${best.version.split('.')[0] ?? ''}`.trim()
}

function capability(facts: DiagnosticFacts, name: string): string {
  const value = facts[name]
  if (value === true) return 'sim'
  if (typeof value === 'string') return 'não'
  return 'não medido'
}

/** "m=19456 t=2 p=1", as the Argon2id measure names a set; null when it is not that. */
function argon2Set(value: string): { m: number; t: number; p: number } | null {
  const found = /^m=(\d+) t=(\d+) p=(\d+)$/.exec(value)
  if (found === null) return null
  return { m: Number(found[1]), t: Number(found[2]), p: Number(found[3]) }
}

/** Why a set did not run, in words: the memory refused, the time out, or something else. */
function argon2Failure(error: string): string {
  if (error.startsWith('prazo de ')) return 'não terminou'
  if (/RangeError|memory|memória/i.test(error)) return 'o navegador recusou a memória'
  return 'não rodou'
}

const describers: Record<DiagnosticId, (facts: DiagnosticFacts) => ReadableResult> = {
  env: (facts) => {
    const lines: string[] = []
    const brands = text(facts, 'brands')
    const brand = brands === null ? null : mainBrand(brands)
    const platform = text(facts, 'platform')
    if (brand !== null) lines.push(platform === null ? brand : `${brand}, no ${platform}`)
    const standalone = flag(facts, 'standalone')
    if (standalone !== null) {
      lines.push(standalone ? 'Instalado na tela de início' : 'Aberto no navegador, não instalado')
    }
    const window = text(facts, 'window')
    const dpr = number(facts, 'dpr')
    if (window !== null) {
      const size = window.replace('x', ' × ')
      lines.push(
        dpr === null ? `Janela de ${size}` : `Janela de ${size}, densidade ${decimal.format(dpr)}`,
      )
    }
    const coarse = flag(facts, 'pointerCoarse')
    const hoverNone = flag(facts, 'hoverNone')
    if (coarse !== null) {
      lines.push(
        coarse
          ? hoverNone === true
            ? 'Toque, sem passar o mouse'
            : 'Toque'
          : hoverNone === true
            ? 'Ponteiro preciso, sem passar o mouse'
            : 'Mouse ou trackpad',
      )
    }
    if (flag(facts, 'reducedMotion') === true) lines.push('Movimento reduzido pelo sistema')
    if (lines.length === 0) lines.push('O navegador não disse nada de si')
    const userAgent = text(facts, 'userAgent')
    return { failed: false, lines, ...(userAgent === null ? {} : { detail: userAgent }) }
  },

  'storage.persisted': (facts) => {
    const persisted = flag(facts, 'persisted')
    return {
      failed: false,
      lines: [
        persisted === null
          ? 'O navegador não respondeu'
          : persisted
            ? 'Sim: o navegador não apaga os dados sozinho'
            : 'Não: o navegador pode apagar os dados se faltar espaço',
      ],
    }
  },

  'storage.persist': (facts) => {
    const granted = flag(facts, 'granted')
    return {
      failed: false,
      lines: [granted === null ? 'O navegador não respondeu' : granted ? 'Concedido' : 'Recusado'],
    }
  },

  'storage.estimate': (facts) => {
    const usage = number(facts, 'usage')
    const quota = number(facts, 'quota')
    if (usage === null && quota === null)
      return { failed: false, lines: ['O navegador não informou'] }
    return {
      failed: false,
      lines: [
        `Usando ${usage === null ? 'um tanto não informado' : formatBytes(usage)} de ${
          quota === null ? 'um limite não informado' : formatBytes(quota)
        }`,
      ],
    }
  },

  opfs: (facts) => {
    const lines = [
      flag(facts, 'same') === true
        ? `Gravou e releu 1 MB: gravar em ${ms(number(facts, 'writeMs'))}, ler em ${ms(number(facts, 'readMs'))}`
        : 'Não chegou a reler o arquivo de teste',
    ]
    const sync = facts['syncHandle']
    if (sync === true) lines.push(`Acesso síncrono num worker: sim, ${ms(number(facts, 'syncMs'))}`)
    else if (typeof sync === 'string') lines.push('Acesso síncrono num worker: não')
    const removed = facts['removed']
    if (typeof removed === 'string')
      lines.push('A pasta de teste ficou; "Apagar dados do diagnóstico" a remove')
    return { failed: false, lines, ...(typeof sync === 'string' ? { detail: sync } : {}) }
  },

  idb: (facts) => ({
    failed: false,
    lines: [
      flag(facts, 'same') === true ? 'Gravou e releu um registro' : 'Não chegou a reler o registro',
    ],
  }),

  'crypto.primitives': (facts) => {
    const required = ['ecdsaP256', 'ecdhP256', 'aesGcm256', 'hkdfSha256']
    const all = required.every((name) => facts[name] === true)
    return {
      failed: false,
      lines: [
        all
          ? 'P-256 (assinar e trocar chaves), AES-256-GCM e HKDF-SHA-256: sim'
          : `ECDSA P-256: ${capability(facts, 'ecdsaP256')}; ECDH P-256: ${capability(facts, 'ecdhP256')}; AES-256-GCM: ${capability(facts, 'aesGcm256')}; HKDF-SHA-256: ${capability(facts, 'hkdfSha256')}`,
        `Ed25519: ${capability(facts, 'ed25519')}; X25519: ${capability(facts, 'x25519')}`,
      ],
    }
  },

  'crypto.key-kept': (facts) => {
    const createdAt = text(facts, 'createdAt')
    const date = createdAt === null ? null : new Date(createdAt)
    const when = date === null || Number.isNaN(date.getTime()) ? null : formatDateTime(date)
    const state = text(facts, 'state')
    const lines: string[] = []
    if (state === 'criada') {
      lines.push(when === null ? 'Criada agora' : `Criada agora, em ${when}`)
      lines.push('Feche o app, reinicie o aparelho e meça de novo para ver se ela ficou')
    } else if (state === 'relida') {
      lines.push(when === null ? 'Relida depois de fechar o app' : `Relida; criada em ${when}`)
      if (flag(facts, 'decrypted') === true) lines.push('Decifrou o texto de teste')
    } else {
      lines.push('Não chegou a ler nem criar a chave')
    }
    if (flag(facts, 'exportRefused') === true) lines.push('Não pode ser exportada')
    return { failed: false, lines }
  },

  pbkdf2: (facts) => ({
    failed: false,
    lines: [
      `${integer.format(100_000)} repetições: ${ms(number(facts, 'it100000Ms'))}`,
      `${integer.format(600_000)} repetições: ${ms(number(facts, 'it600000Ms'))}`,
      `Mediana de ${integer.format(number(facts, 'runs') ?? 3)} medições`,
    ],
  }),

  argon2: (facts) => {
    const lines: string[] = []
    const errors: string[] = []
    for (const [name, value] of Object.entries(facts)) {
      const set = /^[a-z]$/.test(name) && typeof value === 'string' ? argon2Set(value) : null
      if (set === null) continue
      const costs = `${integer.format(set.m / 1024)} MiB, ${integer.format(set.t)} ${
        set.t === 1 ? 'passada' : 'passadas'
      }, paralelismo ${integer.format(set.p)}`
      const error = text(facts, `${name}Error`)
      const median = number(facts, `${name}Ms`)
      if (error !== null) {
        lines.push(`${costs}: ${argon2Failure(error)}`)
        errors.push(`${name}: ${error}`)
      } else if (median !== null) {
        const first = number(facts, `${name}FirstMs`)
        lines.push(
          first === null
            ? `${costs}: ${ms(median)}`
            : `${costs}: ${ms(median)} (a primeira levou ${ms(first)})`,
        )
      } else {
        lines.push(`${costs}: não medido`)
      }
    }
    if (lines.length === 0) lines.push('Nenhum conjunto medido')
    const memory = number(facts, 'deviceMemory')
    lines.push(
      memory === null
        ? 'Memória do aparelho: o navegador não informa'
        : `Memória do aparelho: ${decimal.format(memory)} GB, segundo o navegador`,
    )
    lines.push(
      `Mediana de ${integer.format(number(facts, 'runs') ?? 3)} medições, depois da primeira`,
    )
    return { failed: false, lines, ...(errors.length === 0 ? {} : { detail: errors.join('; ') }) }
  },

  sw: (facts) => {
    if (flag(facts, 'supported') === false) {
      return { failed: false, lines: ['Este navegador não tem service worker'] }
    }
    const lines: string[] = []
    const registered = flag(facts, 'registered')
    const controlled = flag(facts, 'controlled')
    if (registered === false) lines.push('Nenhum registrado para esta página')
    else if (controlled === true) lines.push('Ativo e cuidando desta página')
    else if (registered === true)
      lines.push(
        `Registrado, ainda sem cuidar desta página (ativo: ${yesNo(text(facts, 'active') === 'activated')})`,
      )
    if (flag(facts, 'waiting') === true) lines.push('Uma versão nova espera para entrar')
    if (lines.length === 0) lines.push('O navegador não informou')
    return { failed: false, lines }
  },
}

export function readable(result: DiagnosticResult): ReadableResult {
  const shown = describers[result.id](result.value)
  if (result.ok) return shown
  return { failed: true, lines: ['Não funcionou'], detail: result.error }
}
