import type { DomainContribution } from '@/vault/contrib'

// The blog's part of the index: only what Saúde dos dados needs of it. A note under blog/ is a post
// (or one on its way to be), shown by the blog, never a loose note.

export const blogContribution: DomainContribution = {
  id: 'blog',
  queries: [],
  health: {
    ownsNote: {
      place: (path) => {
        const slash = path.indexOf('/')
        return slash !== -1 && path.slice(0, slash).toLowerCase() === 'blog' ? 'blog' : null
      },
    },
  },
}
