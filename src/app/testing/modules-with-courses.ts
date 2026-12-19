import { courseActivitiesModule } from '@/features/courses/activities-module'
import { coursesModule } from '@/features/courses/module'
import { sourcesModule } from '@/features/sources/module'
import type { AnyModule } from '@/kernel'
import { APP_MODULES } from '@/app/modules'

/**
 * The app's modules with Cursos' area as it was before Fontes took its place (2026-12-19): for the
 * tests of Cursos' screens and places, whose code stays until it is removed for good. The app never
 * runs with it, and the first load never carries it (only tests import this file).
 */
export const APP_MODULES_WITH_COURSES: readonly AnyModule[] = APP_MODULES.flatMap((module) =>
  module === sourcesModule ? [] : module === courseActivitiesModule ? [coursesModule] : [module],
)
