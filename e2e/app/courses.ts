import { expect, type Page } from '@playwright/test'

/**
 * Waits for the list of Cursos itself, with its courses read. Until the screen's code arrives the
 * module route shows a waiting screen whose heading is the module's name, "Cursos", the same as
 * the list's: a test that waits for that heading can act (or have axe measure colours) before the
 * list is there, and then the list comes in, fading in, under it. Only the list's own screen
 * (`.crs-list`) has this heading, and its "reading the courses" line goes once they are read.
 */
export async function waitForCourseList(page: Page): Promise<void> {
  const list = page.locator('.crs-list')
  await expect(list.getByRole('heading', { level: 1, name: 'Cursos' })).toBeVisible()
  await expect(list.locator('.crs-list-body > .crs-state')).toHaveCount(0)
}
