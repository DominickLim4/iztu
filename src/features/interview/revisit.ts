import { Briefcase } from 'lucide-react'
import type { ProfileFactValue, RevisitGroup, RevisitItem } from '@/kernel'
import type { VaultIndex } from '@/vault'
import { INTERVIEW_HISTORY, INTERVIEW_MISSED } from '@/vault/contrib/interview-queries'
import { QUESTIONS_BANK } from '@/vault/contrib/questions-queries'
import { BANK } from './bank'
import { interviewStrings } from './strings'
import { durationText } from './time'

const text = interviewStrings

// What the training gives the rest of the app, read from the log through its domain part: the
// questions last answered wrong (Revisão lists them and sends here to see them again) and the
// trainings done with their time (a number of Perfil). Loaded only when Revisão or Perfil asks.

/** Longest statement Revisão shows of a question, in characters. */
const TITLE_MAX = 90

function cut(value: string): string {
  const line = value.replace(/\s+/gu, ' ').trim()
  return line.length <= TITLE_MAX ? line : `${line.slice(0, TITLE_MAX - 1).trimEnd()}…`
}

/** Revisão's group of the training: the questions last missed, or null when there are none. */
export async function revisitGroup(index: VaultIndex): Promise<RevisitGroup | null> {
  const items = await revisitItems(index)
  if (items.length === 0) return null
  return { label: text.revisitGroup.label, action: text.revisitGroup.action, items }
}

/**
 * The questions last answered wrong, most recent first, each still in the app's bank or in the
 * vault (one removed since is left out): what a round of "Rever erros" asks.
 */
export async function revisitItems(index: VaultIndex): Promise<RevisitItem[]> {
  const misses = await index.contribution(INTERVIEW_MISSED)
  if (misses.length === 0) return []
  const vaultTopics = misses.some((miss) => miss.source === 'vault')
    ? new Map(
        (await index.contribution(QUESTIONS_BANK)).topics.flatMap((topic) =>
          topic.questions.map((question) => [question.id, topic.title] as const),
        ),
      )
    : new Map<string, string>()
  const items: RevisitItem[] = []
  for (const miss of misses) {
    if (miss.source === 'iztu') {
      const question = BANK.questions.find((item) => item.id === miss.id)
      if (question !== undefined) {
        items.push({ key: `iztu:${miss.id}`, title: cut(question.prompt), detail: question.topic })
      }
    } else {
      const topic = vaultTopics.get(miss.id)
      if (topic !== undefined) {
        items.push({ key: `vault:${miss.id}`, title: text.revisitGroup.vaultQuestion(topic) })
      }
    }
  }
  return items
}

/** Trainings done and the time they took; null before the first (Perfil then shows nothing). */
export async function trainingsFact(index: VaultIndex): Promise<ProfileFactValue | null> {
  const history = await index.contribution(INTERVIEW_HISTORY)
  if (history.length === 0) return null
  const trainings = history.filter((item) => item.mode === 'training').length
  const reviews = history.length - trainings
  const spent = history.reduce((sum, item) => sum + item.spentMs, 0)
  return {
    label: text.fact.label,
    Icon: Briefcase,
    value: trainings,
    detail: text.fact.detail(durationText(spent), reviews),
  }
}
