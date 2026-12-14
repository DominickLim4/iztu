import { localDateTime, longLocalDate } from '@/vault/local-time'

const decimal = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 1,
  minimumFractionDigits: 1,
})
const integer = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })
const units = ['KB', 'MB', 'GB', 'TB'] as const

/** 1024-based sizes in pt-BR: '0 bytes', '512 bytes', '12,4 KB', '1,0 GB'. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${integer.format(bytes)} ${bytes === 1 ? 'byte' : 'bytes'}`
  let value = bytes
  let unit: (typeof units)[number] = 'KB'
  for (const candidate of units) {
    value /= 1024
    unit = candidate
    if (value < 1024) break
  }
  return `${decimal.format(value)} ${unit}`
}

export function formatCount(count: number, one: string, many: string): string {
  return `${integer.format(count)} ${count === 1 ? one : many}`
}

/** '1 de dezembro de 2026, 21:40', in the device's time zone as it is now. */
export function formatDateTime(date: Date): string {
  return localDateTime(date)
}

/** '1 de dezembro de 2026', the local day. */
export function formatDate(date: Date): string {
  return longLocalDate(date)
}
