import { createElement, type ReactNode } from 'react'
import { useModules } from '@/kernel'
import { foldersOf, ModuleScope } from './module-host'

// The providers of the modules in use, around the shell: inside the module host (so they reach the
// kernel's ports, the session and the shell's hosts) and outside the screens and commands that
// read them. The shell's own hosts sit outside, so none of them ever reads a module's provider.
// Each provider is lent its module's own trash (its folders); what it wraps is not.

const NO_FOLDERS: readonly string[] = []

/**
 * The providers of the modules in use, nested in list order (the first outermost), around
 * `children`.
 */
export function ModuleProviders({ children }: { children: ReactNode }): ReactNode {
  const { providers } = useModules()
  // Without providers the children stand where they would without this component. The same
  // providers in the same order keep the tree, so a change of modules that leaves them alone does
  // not mount the shell again.
  return providers.reduceRight<ReactNode>(
    (inner, { module, provider }) =>
      createElement(ModuleScope, {
        key: module.id,
        folders: foldersOf(module),
        children: createElement(provider.Provider, {
          children: createElement(ModuleScope, { folders: NO_FOLDERS, children: inner }),
        }),
      }),
    children,
  )
}
