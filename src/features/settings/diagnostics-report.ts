import { DIAGNOSTIC_IDS, type DiagnosticResult, type DiagnosticValue } from '@/platform/types'

// The text of "Copiar resultado": what the device diagnostics found, to paste into a conversation.
// Its form is fixed so it can be read the same way every time: three lines on top (what it is,
// the app's version, the moment in UTC), then one line per measure in the order of DIAGNOSTIC_IDS:
//   <id>: ok <ms> ms; name=value; …
//   <id>: erro <ms> ms; erro="…"; name=value; …
//   <id>: não medido
// Texts are JSON strings (so a line break or a quote never breaks the line), numbers and yes/no
// are bare, an unknown value is null.

function formatValue(value: DiagnosticValue): string {
  if (typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'null'
  if (typeof value === 'boolean') return String(value)
  return 'null'
}

function line(id: string, result: DiagnosticResult | undefined): string {
  if (result === undefined) return `${id}: não medido`
  const parts = [`${id}: ${result.ok ? 'ok' : 'erro'} ${String(result.ms)} ms`]
  if (!result.ok) parts.push(`erro=${formatValue(result.error)}`)
  for (const [name, value] of Object.entries(result.value))
    parts.push(`${name}=${formatValue(value)}`)
  return parts.join('; ')
}

export function diagnosticsReport({
  version,
  measuredAt,
  results,
}: {
  version: string
  measuredAt: Date
  results: readonly DiagnosticResult[]
}): string {
  const byId = new Map(results.map((result) => [result.id, result]))
  return [
    'study-dom: diagnóstico do aparelho',
    `versão: ${version}`,
    `data: ${measuredAt.toISOString()}`,
    ...DIAGNOSTIC_IDS.map((id) => line(id, byId.get(id))),
  ].join('\n')
}
