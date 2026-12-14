import type { VaultPath } from '@/platform/types'
import { pathKey } from './paths'

// Where the blog's files are, apart from reading them (blog.ts): a page that only asks whether a
// path is the blog's does not load the frontmatter reader with it.

export const BLOG_DIR = 'blog'

/** Whether `path` is in blog/ (any depth). */
export function isInBlogDir(path: VaultPath): boolean {
  return pathKey(path).startsWith(`${BLOG_DIR}/`)
}
