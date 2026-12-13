// The attention mode's screens load apart from the first page: right after it when the mode's
// button is shown (see ./start), or when Configurações › Acessibilidade opens.

export type AttentionCode = typeof import('./index')

let codePromise: Promise<AttentionCode> | null = null

/** The mode's code, kept once it arrived; a failed load is forgotten, so the next one loads. */
export function loadAttentionCode(): Promise<AttentionCode> {
  codePromise ??= import('./index').catch((error: unknown) => {
    codePromise = null
    throw error
  })
  return codePromise
}
