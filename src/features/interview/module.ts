import { Briefcase } from 'lucide-react'
import {
  contribute,
  defineModule,
  go,
  profileFactSlot,
  revisitSlot,
  type AnyModule,
  type ProfileFact,
  type Revisits,
} from '@/kernel'
import { interviewLabels as text } from './labels'
import {
  INTERVIEW_MODULE_ID,
  INTERVIEW_SLUG,
  formatInterview,
  interviewPlace,
  parseInterview,
  type InterviewLocation,
} from './places'

// The training for interviews as the app sees it before its screen is loaded: where it lives in
// the address bar, its place in the navigation (Prática), its commands, its menu in the menu bar,
// its guide, the kind of event it writes in the log, and what it gives Revisão (the questions last
// missed) and Perfil (trainings done and their time) through the app's slots. The screen, the
// engine and the bank of questions come on demand from ./route; what it gives the slots reads the
// log through its domain part and loads ./revisit only when asked. This file stays light.
//
// No item in "Novo": "Novo" makes things in the vault, and a training writes nothing there.

export { INTERVIEW_MODULE_ID, type InterviewLocation } from './places'

const revisit = () => import('./revisit')

const revisits: Revisits = {
  place: interviewPlace('review'),
  read: (index) => revisit().then((loaded) => loaded.revisitGroup(index)),
}

const trainingsFact: ProfileFact = {
  read: (index) => revisit().then((loaded) => loaded.trainingsFact(index)),
}

export const interviewModule: AnyModule = defineModule<InterviewLocation>({
  id: INTERVIEW_MODULE_ID,
  label: text.name,
  route: {
    location: {
      slug: INTERVIEW_SLUG,
      parse: parseInterview,
      format: formatInterview,
      // A training is not a place to come back to from the palette's recents.
      recentKey: () => null,
      startsTour: (location) => location.view === 'start',
    },
    load: () => import('./route').then((loaded) => ({ Screen: loaded.InterviewRoute })),
    texts: { loading: text.loading, loadFailed: text.loadFailed },
  },
  // After Problemas (10) and Questões (20): it draws from both.
  nav: {
    group: 'practice',
    order: 30,
    icon: Briefcase,
    // Technical interviews: marked in the opening only for software development.
    setup: { text: text.about, offFor: ['general', 'medicine'] },
  },
  menu: () => import('./menu'),
  commands: [
    {
      id: 'nav.interview',
      title: text.goInterview,
      group: 'navigation',
      area: true,
      keywords: text.keywords.go,
      run: () => {
        go(interviewPlace())
      },
    },
    {
      id: 'interview.review',
      title: text.reviewMisses,
      area: true,
      keywords: text.keywords.review,
      run: () => {
        go(interviewPlace('review'))
      },
    },
  ],
  tour: {
    steps: [
      { ...text.tour.choose, target: 'interview-choose' },
      { ...text.tour.history, target: 'interview-history', optional: true },
      { ...text.tour.keys, target: null },
    ],
  },
  ext: ['session'],
  slots: [
    contribute(revisitSlot, INTERVIEW_MODULE_ID, revisits),
    contribute(profileFactSlot, INTERVIEW_MODULE_ID, trainingsFact),
  ],
})
