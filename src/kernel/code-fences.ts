// The fence words (```python) whose blocks the notes always show as code: highlighted, and some of
// them run. A module or a plugin never draws a block of one of these languages in their place.
// Kept apart from the kernel's index: only code that loads on demand reads it (the plugins' runtime,
// to say why a plugin does not draw a language). The notes' editor answers for itself
// (`languageEntry`); a test there keeps the two the same.

export const CODE_FENCE_LANGUAGES: ReadonlySet<string> = new Set([
  ...['python', 'py', 'gyp', 'ipython'],
  ...['javascript', 'js', 'jsx', 'mjs', 'cjs'],
  ...['typescript', 'ts', 'tsx', 'mts', 'cts'],
  ...['java', 'jsp'],
  ...['c', 'h'],
  ...['cpp', 'cc', 'c++', 'h++', 'hpp', 'hh', 'hxx', 'cxx'],
  ...['csharp', 'cs', 'c#'],
  ...['go', 'golang'],
  ...['rust', 'rs'],
  ...['kotlin', 'kt', 'kts'],
  'swift',
  ...['ruby', 'rb', 'gemspec', 'podspec', 'thor', 'irb'],
  'php',
  'sql',
  ...['bash', 'sh', 'zsh'],
  ...['json', 'jsonc', 'json5'],
  ...['yaml', 'yml'],
  ...['xml', 'html', 'xhtml', 'rss', 'atom', 'xjb', 'xsd', 'xsl', 'plist', 'wsf', 'svg'],
  'css',
  ...['markdown', 'md', 'mkdown', 'mkd'],
  ...['diff', 'patch'],
])
