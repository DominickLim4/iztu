import { CHALLENGES } from './challenges'
import type { Bank } from './format'
import { QUESTIONS } from './questions'

// The app's bank, as one value: imported only on demand, by the screen when a training starts.
export const BANK: Bank = { questions: QUESTIONS, challenges: CHALLENGES }
