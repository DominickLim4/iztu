// Plugins: code from the vault that the person turns on per device, run isolated by src/plugins.
// The app knows the module by its light declaration; the runtime, the host and the screens load on
// demand.
export { pluginsModule, type PluginsLocation } from './module'
