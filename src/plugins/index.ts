// Plugins: code from the vault, run in an isolated worker (a sandboxed frame with an opaque origin,
// no network, no storage, no eval), reaching the app only through checked messages. The app
// imports this module on demand, never in the first load.

export { startPlugin, PluginCallError } from './host'
export type {
  Broker,
  BrokerContext,
  BrokerParams,
  CommandRegistration,
  PluginEvent,
  PluginHandle,
  PluginStatus,
  StartPluginOptions,
  StopReason,
} from './host'
export { runIsolationProbe } from './probe'
export type { ProbeCheck, ProbeCheckId, ProbeResult } from './probe'
export {
  MANIFEST_LIMITS,
  PLUGIN_ID,
  isPluginFolder,
  pluginHash,
  readManifest,
  readPluginCode,
  withinFolders,
} from './manifest'
export type { CodeCheck, ManifestCheck, PluginManifest, PluginPermissions } from './manifest'
export { PLUGIN_LIMITS } from './limits'
export type { PluginParams, PluginResults } from './protocol'
export type { WireUiNode } from './ui-tree'
export type { CallErrorCode, PluginMethod } from './channel'
export type * from './api'
