// "Novo cofre…" asked for from outside Configurações (the command palette): the part of Dados that
// lists the vaults opens its dialog when it shows, or at once if it is already on screen.

let asked = false
const listeners = new Set<() => void>()

/** Asks the list of vaults to open "Novo cofre" (the caller goes to Configurações › Dados). */
export function askForNewVault(): void {
  asked = true
  for (const listener of [...listeners]) listener()
}

/** Whether "Novo cofre" was asked for since the last time; asking is answered once. */
export function takeNewVaultRequest(): boolean {
  const was = asked
  asked = false
  return was
}

export function subscribeNewVaultRequest(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
