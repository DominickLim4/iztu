import { createElement, type ReactNode } from 'react'
import { useModules, type ModuleStarts } from '@/kernel'
import { foldersOf, ModuleScope } from './module-host'

// The providers of the modules in use, around the shell: inside the module host (so they reach the
// kernel's ports, the session and the shell's hosts) and outside the screens and commands that
// read them. The shell's own hosts sit outside, so none of them ever reads a module's provider.
// Each provider is lent its module's own trash (its folders); what it wraps is not. Each is handed
// what its own module's start made (`start`), and nothing of another module's.

const NO_FOLDERS: readonly string[] = []

/**
 * The providers of the modules in use, nested in list order (the first outermost), around
 * `children`.
 */
export function ModuleProviders({
  starts,
  children,
}: {
  /** What the modules' starts made; each provider gets its own module's as `start`. */
  starts: ModuleStarts
  children: ReactNode
}): ReactNode {
  const { providers } = useModules()
  // Without providers the children stand where they would without this component. The same
  // providers in the same order keep the tree, so a change of modules that leaves them alone does
  // not mount the shell again.
  return providers.reduceRight<ReactNode>(
    (inner, { module, provider }) =>
      createElement(ModuleScope, {
        key: module.id,
        folders: foldersOf(module),
        module: module.id,
        children: createElement(provider.Provider, {
          start: starts.of(module),
          children: createElement(ModuleScope, {
            folders: NO_FOLDERS,
            module: null,
            children: inner,
          }),
        }),
      }),
    children,
  )
}
