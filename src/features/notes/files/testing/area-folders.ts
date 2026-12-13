import { defineModule, installModules, type AnyModule } from '@/kernel'

// For the notes' unit tests: the top folders the app's modules keep (courses/, problems/, tracks/,
// flashcards/, blog/, questions/), each kept by a module of its own, as the notes find them in the
// registry when the app runs (the browser tests install the app's own modules).

export const AREA_FOLDER_MODULES: readonly AnyModule[] = [
  'courses',
  'problems',
  'tracks',
  'flashcards',
  'blog',
  'questions',
].map((folder) => defineModule({ id: `area-${folder}`, label: folder, folders: [folder] }))

/** Installs AREA_FOLDER_MODULES (with `more`) until the returned function is called. */
export function installAreaFolders(more: readonly AnyModule[] = []): () => void {
  return installModules([...more, ...AREA_FOLDER_MODULES])
}
