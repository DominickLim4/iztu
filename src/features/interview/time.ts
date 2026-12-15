// How the training writes time: the clock as minutes and seconds ("04:07", "1:02:30" past an
// hour), and a duration in words ("2 h 30 min", "45 s").

const pad = (value: number) => String(value).padStart(2, '0')

/** The clock: whole seconds, rounded up so that it reads 00:00 only once the time is over. */
export function clockText(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  return hours > 0
    ? `${String(hours)}:${pad(minutes)}:${pad(seconds)}`
    : `${pad(minutes)}:${pad(seconds)}`
}

/** A duration in words, to the minute past one minute and to the second below it. */
export function durationText(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000))
  if (seconds < 60) return `${String(seconds)} s`
  const minutes = Math.round(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return `${String(minutes)} min`
  return rest === 0 ? `${String(hours)} h` : `${String(hours)} h ${String(rest)} min`
}

/** The clock said in words, for a screen reader: "4 minutos e 7 segundos". */
export function spokenClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  const m = `${String(minutes)} ${minutes === 1 ? 'minuto' : 'minutos'}`
  const s = `${String(seconds)} ${seconds === 1 ? 'segundo' : 'segundos'}`
  if (minutes === 0) return s
  return seconds === 0 ? m : `${m} e ${s}`
}
