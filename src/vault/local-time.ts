import { localDate } from './dates'

// Instants (a save, a copy, an event of the log: Dates, milliseconds or ISO strings, which are
// UTC) as a person reads them: in the device's time zone as it is when the text is made. A
// formatter made once, when the app opened, keeps the zone of that moment; a device that set its
// zone after the app opened (or a trip) then showed every time hours off, in UTC. So the zone is
// asked each time and the formatters are kept by zone. Calendar dates written in the vault
// ('AAAA-MM-DD') are not instants: see dates.ts and the screens that write them out.

type Instant = Date | number | string

const LOCALE = 'pt-BR'

const CLOCK: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' }
const LONG_DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }

/** By zone, then by the options' object: each screen passes the same constant every time. */
const formats = new Map<string, WeakMap<Intl.DateTimeFormatOptions, Intl.DateTimeFormat>>()

/** The device's time zone now, as an IANA name ('America/Sao_Paulo'). */
export function currentTimeZone(): string {
  return new Intl.DateTimeFormat().resolvedOptions().timeZone
}

/**
 * An instant in words, in pt-BR, in the device's time zone now. `options` without `timeZone`; keep
 * it a constant of the module that calls, so its formatter is made once per zone.
 */
export function formatInstant(at: Instant, options: Intl.DateTimeFormatOptions): string {
  const zone = currentTimeZone()
  let byOptions = formats.get(zone)
  if (byOptions === undefined) {
    byOptions = new WeakMap()
    formats.set(zone, byOptions)
  }
  let formatter = byOptions.get(options)
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat(LOCALE, { ...options, timeZone: zone })
    byOptions.set(options, formatter)
  }
  return formatter.format(new Date(at))
}

/** The local time of day: '12:17'. */
export function clockTime(at: Instant): string {
  return formatInstant(at, CLOCK)
}

/** The local day in words: '13 de dezembro de 2026'. */
export function longLocalDate(at: Instant): string {
  return formatInstant(at, LONG_DATE)
}

/** The local day and time: '13 de dezembro de 2026, 12:17'. */
export function localDateTime(at: Instant): string {
  return `${longLocalDate(at)}, ${clockTime(at)}`
}

/** The local calendar day of an instant, 'AAAA-MM-DD': 22:30 in Brasília is still that day. */
export function localDayOf(at: Instant): string {
  return localDate(new Date(at))
}
