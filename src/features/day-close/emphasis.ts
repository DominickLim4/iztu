/** "Fechar o dia" stands out on Início from this hour (local time) until midnight. */
export const CLOSE_DAY_HOUR = 18

export function closeDayEmphasis(now: Date): boolean {
  return now.getHours() >= CLOSE_DAY_HOUR
}
