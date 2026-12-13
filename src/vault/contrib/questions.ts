import { z } from 'zod'
import { answer, type DomainContribution, type IndexView } from '@/vault/contrib'
import { isCoursePath, resolveOutline } from '@/vault/course-format'
import { byPath } from '@/vault/indexer/picture'
import type { IndexedQuestion, IndexedQuestionTopic, QuestionBank } from '@/vault/indexer/types'
import type { CourseProgress } from '@/vault/log/course-progress'
import { basename, dirname } from '@/vault/paths'
import { isQuestionTopicPath, topicGroups, topicTitle } from '@/vault/question-format'
import { QUESTIONS_BANK } from './questions-queries'

// Questões' part of the index: the bank's own topics (files under questions/) and the lessons of
// the courses that have quizzes, each question with the state its last answer in the log gives.
//
// The lessons are read here from what the index read of each course's outline and of each lesson's
// note, not asked of Cursos: Questões needs only where each lesson is, its title and id and its
// module's name, and Cursos is not a part of the index of its own yet (T-B2-3b). The names follow
// Cursos' rules (a lesson's title, else the outline's alias, else its target; its id, else the
// note's; the course's title, else its folder's name), checked against Cursos' own answer by
// questions.test.ts.

/** The questions of a topic, each with the state its last answer gives, and the topic's counts. */
function questionTopic(
  topic: Omit<IndexedQuestionTopic, 'questions' | 'total' | 'answered' | 'right' | 'wrong'>,
  quizzes: readonly { id: string }[],
  progress: CourseProgress,
): IndexedQuestionTopic {
  let lastAt: string | undefined
  const questions = quizzes.map((quiz): IndexedQuestion => {
    const answers = progress.activities.get(quiz.id)
    const question: IndexedQuestion = {
      id: quiz.id,
      state: answers === undefined ? 'new' : answers.correct ? 'right' : 'wrong',
    }
    if (answers !== undefined) {
      question.lastAt = answers.lastAt
      if (lastAt === undefined || answers.lastAt > lastAt) lastAt = answers.lastAt
    }
    return question
  })
  const count = (state: IndexedQuestion['state']) =>
    questions.filter((question) => question.state === state).length
  const result: IndexedQuestionTopic = {
    ...topic,
    questions,
    total: questions.length,
    answered: questions.length - count('new'),
    right: count('right'),
    wrong: count('wrong'),
  }
  if (lastAt !== undefined) result.lastAt = lastAt
  return result
}

function bank(view: IndexView): QuestionBank {
  const notes = view.notes()
  const progress = view.progress().courses
  const paths = [...notes.keys()].sort(byPath)
  const topics: IndexedQuestionTopic[] = []
  for (const path of paths) {
    const note = notes.get(path)
    if (note === undefined || !isQuestionTopicPath(path)) continue
    const record = note.record?.questions
    topics.push(
      questionTopic(
        {
          path,
          source: 'own',
          title: topicTitle(path, note.record?.headings ?? []),
          groups: topicGroups(path),
          broken: (record?.broken ?? []).map((item) => ({ ...item })),
        },
        record?.quizzes ?? [],
        progress,
      ),
    )
  }
  // Each course's lessons in its outline's order, the courses by path.
  for (const coursePath of paths) {
    if (!isCoursePath(coursePath)) continue
    const facts = notes.get(coursePath)?.record?.course
    const dir = dirname(coursePath)
    const title = facts?.title ?? basename(dir)
    const outline = resolveOutline(coursePath, facts?.lessons ?? [], (target, from) =>
      view.resolve(target, from),
    )
    for (const entry of outline.lessons) {
      if (entry.path === null) continue
      const record = notes.get(entry.path)?.record
      const lesson = record?.lesson
      const quizzes = (lesson?.activities ?? []).filter((activity) => activity.kind === 'quiz')
      if (quizzes.length === 0) continue
      const groups = [title]
      const moduleName = facts?.modules[entry.module]
      if (moduleName !== undefined) groups.push(moduleName)
      const owner: NonNullable<IndexedQuestionTopic['course']> = {
        dir,
        title,
        target: entry.target,
      }
      const id = lesson?.id ?? record?.id
      if (id !== undefined) owner.lesson = id
      topics.push(
        questionTopic(
          {
            path: entry.path,
            source: 'course',
            title: lesson?.title ?? entry.title ?? entry.target,
            groups,
            course: owner,
            broken: [],
          },
          quizzes.map((quiz) => ({ id: quiz.id })),
          progress,
        ),
      )
    }
  }
  return { topics }
}

export const questionsContribution: DomainContribution = {
  id: 'questions',
  queries: [answer(QUESTIONS_BANK, z.tuple([]), bank)],
}
