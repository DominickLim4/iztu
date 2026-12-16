import { z } from 'zod'
import { answer, type DomainContribution, type IndexView } from '@/vault/contrib'
import { byPath } from '@/vault/indexer/picture'
import type { IndexedQuestion, IndexedQuestionTopic, QuestionBank } from '@/vault/indexer/types'
import type { CourseProgress } from '@/vault/log/course-progress'
import { isQuestionTopicPath, topicGroups, topicTitle } from '@/vault/question-format'
import { COURSES_LIST } from './courses-queries'
import { QUESTIONS_BANK } from './questions-queries'

// Questões' part of the index: the bank's own topics (files under questions/) and the lessons of
// the courses that have quizzes, each question with the state its last answer in the log gives.
// The lessons, with their names and quizzes, are Cursos' answer: Questões asks it, and never reads
// a course's outline itself.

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

async function bank(view: IndexView): Promise<QuestionBank> {
  const notes = view.notes()
  const progress = view.progress().courses
  const paths = [...notes.keys()].sort(byPath)
  const topics: IndexedQuestionTopic[] = []
  for (const path of paths) {
    const note = notes.get(path)
    if (note === undefined || !isQuestionTopicPath(path)) continue
    const record = note.record?.questions
    const own: Parameters<typeof questionTopic>[0] = {
      path,
      source: 'own',
      title: topicTitle(path, note.record?.headings ?? []),
      groups: topicGroups(path),
      broken: (record?.broken ?? []).map((item) => ({ ...item })),
    }
    const mount = view.mountOf(path)
    if (mount !== null) own.mount = { ...mount }
    topics.push(questionTopic(own, record?.quizzes ?? [], progress))
  }
  // Each course's lessons in its outline's order, the courses by path.
  for (const course of await view.ask(COURSES_LIST)) {
    for (const lesson of course.lessons) {
      if (lesson.path === null) continue
      const quizzes = lesson.activities.filter((activity) => activity.kind === 'quiz')
      if (quizzes.length === 0) continue
      const groups = [course.title]
      if (lesson.moduleName !== undefined) groups.push(lesson.moduleName)
      const owner: NonNullable<IndexedQuestionTopic['course']> = {
        dir: course.dir,
        title: course.title,
        target: lesson.target,
      }
      if (lesson.id !== undefined) owner.lesson = lesson.id
      const topic: Parameters<typeof questionTopic>[0] = {
        path: lesson.path,
        source: 'course',
        title: lesson.title,
        groups,
        course: owner,
        broken: [],
      }
      if (course.mount !== undefined) topic.mount = { ...course.mount }
      topics.push(
        questionTopic(
          topic,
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
  needs: ['courses'],
  // A topic of the bank lives in Questões, which counts its quizzes that cannot be read; its links,
  // cards and emptiness are checked as any note's.
  health: { ownsNote: { place: (path) => (isQuestionTopicPath(path) ? 'topic' : null) } },
  queries: [answer(QUESTIONS_BANK, z.tuple([]), bank)],
}
