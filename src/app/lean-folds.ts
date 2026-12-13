// The side lists Tela enxuta folds are what the modules put in the kernel's `leanFoldSlot` (a
// course's topics are Cursos', under the key `topics`); the Atenção mode reads them there. The app
// keeps one key from the modules: `sidebar`, which the memory of Tela enxuta keeps under the name a
// list of that key would have ('sidebarCollapsed').

/** The keys of the slot no module may take. */
export const APP_LEAN_FOLD_KEYS: readonly string[] = ['sidebar']
