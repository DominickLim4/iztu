import { Repeat } from 'lucide-react'
import { contribute, defineModule, go, reviewSlot, type AnyModule } from '@/kernel'
import { reviewLabels as text, reviewTour } from './labels'
import {
  REVIEW_ID,
  formatReview,
  parseReview,
  reviewPlace,
  reviewStartsTour,
  type ReviewLocation,
} from './places'
import { reviewService } from './service'
import { currentTimeZone } from '@/vault/local-time'

// Revisão (the spaced repetition of cards and problems) as the app sees it before its screen is
// loaded: where it lives in the address bar, its place and its count in the navigation, its two
// commands, its menu in the menu bar, its guide, its step among the first steps, its part of
// Início's greeting, and the queue for the parts of the app that plan or count reviews (Estudar
// agora, Início: `reviewSlot`). The screen comes on demand from ./route. This file stays light: it
// never imports ./index, the screen, ./strings, the session's rules nor the menu.
//
// A pane on Revisão is titled by the area, as before: no `title`. The queue and a session started at
// once are two screens, as before: no `screen`. Nothing of it is remembered among the recents.

export { REVIEW_ID, type ReviewLocation } from './places'

export const reviewModule: AnyModule = defineModule<ReviewLocation>({
  id: REVIEW_ID,
  label: text.name,
  route: {
    location: {
      parse: parseReview,
      format: formatReview,
      startsTour: reviewStartsTour,
    },
    load: () => import('./route').then((loaded) => ({ Screen: loaded.ReviewRoute })),
    texts: { loading: text.loading, loadFailed: text.loadFailed },
  },
  // After Início (10) and Tarefas (20), where it has always been.
  nav: {
    group: 'today',
    order: 30,
    icon: Repeat,
    setup: { text: text.about },
    count: {
      read: ({ index }) => reviewService.count(index),
      spoken: text.countSpoken,
      // A review recorded, or a card written in any note, changes it.
      log: true,
      anywhere: true,
    },
  },
  menu: () => import('./menu'),
  commands: [
    {
      id: 'nav.review',
      title: text.goReview,
      group: 'navigation',
      area: true,
      keywords: text.keywords['nav.review'],
      run: () => {
        go(reviewPlace(false))
      },
    },
    {
      id: 'review.start',
      title: text.startReview,
      area: true,
      keywords: text.keywords['review.start'],
      run: () => {
        go(reviewPlace(true))
      },
    },
  ],
  // The id stays 'review', the area's: the guide a device has seen stays seen.
  tour: { steps: reviewTour },
  // After the first note (10) and the first pack (20): something was reviewed once.
  firstSteps: [
    {
      id: REVIEW_ID,
      label: text.firstStep,
      order: 30,
      command: 'nav.review',
      done: async (index) =>
        (await index.activity(new Date().toISOString(), currentTimeZone())).totals.all.reviews > 0,
    },
  ],
  // After the tasks of the day (10): "3 tarefas para hoje e 12 revisões."
  greeting: [
    {
      id: REVIEW_ID,
      order: 20,
      read: async (index) => {
        const count = await reviewService.count(index)
        return { count, text: text.greeting(count) }
      },
    },
  ],
  slots: [contribute(reviewSlot, 'queue', reviewService)],
})
