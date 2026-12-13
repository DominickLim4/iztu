import type { ReviewService } from '@/kernel'
import { isReviewPlace, reviewPlace } from './places'

// Revisão for the other parts of the app (`reviewSlot`): today's queue as the index makes it (in
// its worker, so no scheduling code comes to the page), its places, and whether a session started
// now has anything to show, from the session's own rule (./session, loaded on first use).

const TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone

export const reviewService: ReviewService = {
  async count(index) {
    const queue = await index.reviewQueue(new Date().toISOString(), TIME_ZONE)
    return queue.counts.due + queue.fresh.length
  },
  async today(index) {
    const now = new Date()
    const [queue, session] = await Promise.all([
      index.reviewQueue(now.toISOString(), TIME_ZONE),
      import('./session'),
    ])
    return {
      due: queue.due,
      fresh: queue.fresh.length,
      doneToday: queue.counts.doneToday,
      ready: !session.nothingToReview(queue, now.getTime()),
    }
  },
  place: reviewPlace,
  shows: isReviewPlace,
}
