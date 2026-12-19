import type { IndexedCourse, IndexedLesson } from '@/vault'
import { COURSES_LIST } from '@/vault/contrib/courses-queries'
import { splitFrontmatter } from '@/vault/notes'
import { pathKey } from '@/vault/paths'
import { ToolInputError } from './errors'
import { findCourse, titleKey } from './lookup'
import type { ToolOutput } from './output'
import type { OpenedVault } from './vault'

// Courses through the MCP server, read only: the courses the person has in courses/ (Cursos left
// the app on 2026-12-19; their files open as notes), listed and read so a conversation can still
// draw on them. The server no longer creates nor edits courses or lessons.

/** The longest lesson body get_course shows whole. */
export const MAX_LESSON_TEXT = 200_000

export async function listCourses(vault: OpenedVault): Promise<ToolOutput> {
  const courses = await vault.index().contribution(COURSES_LIST)
  if (courses.length === 0) return { text: 'Nenhum curso no cofre ainda.' }
  const lines = [`${String(courses.length)} curso(s):`]
  for (const course of courses) {
    const pending = course.lessons.filter((lesson) => lesson.path === null).length
    const facts = [
      course.category === undefined ? 'sem categoria' : `categoria: ${course.category.join('/')}`,
      ...(course.level === undefined ? [] : [`nível: ${course.level}`]),
      `${String(course.modules.length)} módulos`,
      `${String(course.lessons.length)} aulas`,
      `${String(pending)} pendente${pending === 1 ? '' : 's'}`,
    ]
    lines.push(`- ${course.title} — ${course.dir} (${facts.join(', ')})`)
  }
  return { text: lines.join('\n') }
}

/** The lesson of `course` the model names, by its outline name or its exact title. */
export function findLesson(course: IndexedCourse, query: string): IndexedLesson {
  const exact =
    course.lessons.find((lesson) => lesson.target === query) ??
    course.lessons.find((lesson) => pathKey(lesson.target) === pathKey(query))
  if (exact !== undefined) return exact
  const matches = course.lessons.filter((lesson) => titleKey(lesson.title) === titleKey(query))
  const [first] = matches
  if (first !== undefined && matches.length === 1) return first
  const listed = course.lessons
    .slice(0, 40)
    .map((lesson) => `${lesson.target} ("${lesson.title}")`)
    .join(', ')
  throw new ToolInputError(
    matches.length > 1
      ? `Há mais de uma aula com o título "${query}" em "${course.title}": use o nome no sumário (${matches.map((lesson) => lesson.target).join(', ')}).`
      : `O curso "${course.title}" não tem a aula "${query}". Aulas: ${listed}.`,
  )
}

function outlineText(course: IndexedCourse): string[] {
  const lines: string[] = []
  let module = -2
  for (const lesson of course.lessons) {
    if (lesson.module !== module) {
      module = lesson.module
      lines.push(
        '',
        module === -1 ? '(antes do primeiro módulo)' : `## ${course.modules[module] ?? ''}`,
      )
    }
    const state =
      lesson.path === null
        ? 'pendente'
        : `escrita, ${String(lesson.activities.length)} atividades${lesson.brokenActivities > 0 ? `, ${String(lesson.brokenActivities)} quebradas` : ''}`
    lines.push(`- ${lesson.target} — ${lesson.title} (${state})`)
  }
  // Modules with no lesson yet still exist.
  for (const [index, name] of course.modules.entries()) {
    if (!course.lessons.some((lesson) => lesson.module === index))
      lines.push('', `## ${name}`, '(sem aulas)')
  }
  return lines
}

export async function getCourse(
  vault: OpenedVault,
  input: { course: string; lesson?: string | undefined },
): Promise<ToolOutput> {
  const course = await findCourse(vault.index(), input.course)
  if (input.lesson === undefined) {
    const lines = [`# ${course.title}`, `Pasta: ${course.dir}`]
    const facts = [
      ...(course.level === undefined ? [] : [`nível: ${course.level}`]),
      ...(course.category === undefined ? [] : [`categoria: ${course.category.join('/')}`]),
      ...(course.language === undefined ? [] : [`idioma: ${course.language}`]),
      ...(course.origin === undefined ? [] : ['conteúdo gerado']),
    ]
    if (facts.length > 0) lines.push(facts.join(' · '))
    if (course.description !== undefined) lines.push('', course.description)
    lines.push(...outlineText(course))
    return { text: lines.join('\n'), path: course.dir }
  }
  const lesson = findLesson(course, input.lesson)
  if (lesson.path === null) {
    throw new ToolInputError(
      `A aula "${lesson.title}" (${lesson.target}) ainda está pendente: não tem texto.`,
    )
  }
  const whole = (await vault.fs.readText(lesson.path)).text
  const { body } = splitFrontmatter(whole)
  const cut = body.length > MAX_LESSON_TEXT
  const text = [
    `# ${lesson.title}`,
    `Arquivo: ${lesson.path}`,
    '',
    cut ? body.slice(0, MAX_LESSON_TEXT) : body,
    ...(cut ? ['', `(texto cortado em ${String(MAX_LESSON_TEXT)} caracteres)`] : []),
  ].join('\n')
  return { text, path: lesson.path }
}
