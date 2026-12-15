import type { BankQuestion } from '@/features/interview/bank/format'
import { complexidade } from './complexidade'
import { estruturas } from './estruturas'
import { linguagens } from './linguagens'
import { sistemas } from './sistemas'

// Every question of the app's bank: a list per topic, in this order.
export const QUESTIONS: readonly BankQuestion[] = [
  ...estruturas,
  ...complexidade,
  ...linguagens,
  ...sistemas,
]
