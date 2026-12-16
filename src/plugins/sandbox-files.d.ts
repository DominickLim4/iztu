/**
 * Where the build serves a plugin's frame as a file of its own, under its own policy (the desktop
 * build: /plugin-frame.html); null where the page builds the frame in place (srcdoc).
 */
declare module 'virtual:plugin-frame-file' {
  const url: string | null
  export default url
}

/**
 * The web build's document a plugin's frame is created in, relative to the page
 * (plugin-host.html): the frame, built in place, inherits that document's policy instead of the
 * page's. Null in the development server, the browser tests and the desktop build.
 */
declare module 'virtual:plugin-host-file' {
  const url: string | null
  export default url
}
