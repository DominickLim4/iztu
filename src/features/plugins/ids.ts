// Names the plugins' module shares between its light part (the definition and the provider, in the
// first load) and the code that comes on demand. What the device keeps is never in the vault.

export const PLUGINS_ID = 'plugins'
/** Configurações › Plugins: '#/configuracoes/plugins'. */
export const PLUGINS_SECTION = 'plugins'
/** Where the vault keeps plugins: one folder per plugin, named by its id. */
export const PLUGINS_DIR = '.studydom/plugins'

/**
 * The plugins this device runs for the vault `vaultId`, each bound to the hash of the code the
 * person accepted (consent.ts). Read at start, without the host, to know whether any is on.
 */
export const consentKey = (vaultId: string) => `plugins-consent:${vaultId}`
/** "Desligar todos os plugins neste aparelho": true while it holds. */
export const DEVICE_OFF_KEY = 'plugins-off'
/** The last isolation self-test on this device, with the app version it ran in. */
export const PROBE_KEY = 'plugins-probe'
