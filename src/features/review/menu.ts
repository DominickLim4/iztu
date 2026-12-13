import type { ModuleMenu } from '@/kernel'
import { quiet, withMeta } from '@/ui/menu-bar-entries'
import type { ReviewLocation } from './places'
import { reviewService } from './service'

// Revisão's menu in the menu bar: "Revisar agora" with what is due today, which starts a session at
// once. Read in the background from the vault's index, again after a review is recorded (the event
// log) and after a card is written anywhere, so this file loads when the bar is shown, never with
// the module's definition. Until its own reading answers, it says the navigation's count.

const number = (n: number) => n.toLocaleString('pt-BR')

const text = {
  reading: 'Lendo…',
  now: 'Revisar agora',
  nowSpoken: (n: number) => `Revisar agora, ${number(n)} ${n === 1 ? 'revisão' : 'revisões'}`,
  none: 'Nenhuma revisão pendente',
}

export const menu: ModuleMenu<ReviewLocation, number> = {
  read: ({ index }) => reviewService.count(index),
  log: true,
  anywhere: true,
  entries(context, due) {
    if (due === null && context.count === null) return [quiet('review-loading', text.reading)]
    const shown = due ?? Math.max(0, context.count ?? 0)
    if (shown === 0) return [quiet('review-none', text.none)]
    return [
      withMeta(
        context.item('review-now', text.now, { start: true }),
        number(shown),
        text.nowSpoken(shown),
      ),
    ]
  },
}
