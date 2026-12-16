// The policy of a plugin's frame: no network, no eval. Its one script is allowed by
// `scriptSource`: a nonce when the page builds the frame in place (srcdoc), a hash when the frame
// is a file of its own (the desktop build) or sits in the plugins' host document (the web build).
// The worker that runs the plugin, and main.js itself, are loaded from blob: URLs the frame makes;
// workers made from blob: URLs inherit this policy. Unlike the code runner's frame, neither eval
// nor WebAssembly is allowed: a plugin is plain JavaScript and needs neither.
// No imports: the build loads this module in Node.

export function pluginFrameContentPolicy(scriptSource: string): string {
  return [
    "default-src 'none'",
    `script-src ${scriptSource} blob:`,
    'worker-src blob:',
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')
}
