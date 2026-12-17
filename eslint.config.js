import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { includeIgnoreFile } from '@eslint/compat'
import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import { defineConfig } from 'eslint/config'
import tseslint from 'typescript-eslint'

// Module boundaries. Imports that cross a folder inside src/ must use the '@/' alias,
// so every rule below can match on the import specifier alone.
// A '..' segment anywhere ('../x', './../x', './a/../../x') leaves the folder.
const parentRelative = {
  regex: '(^|/)\\.\\.(/|$)',
  message: "Import from another folder through the '@/' alias so module boundaries can be checked.",
}
const platformAdapter = {
  regex: '^@/platform/(?!types$)',
  message: 'Only src/app chooses a platform adapter. Depend on @/platform/types instead.',
}
// Tests may run against the in-memory adapter and the shared contract helpers, never the browser one.
const platformAdapterInTests = {
  regex: '^@/platform/(?!types$|memory/memory$|testing/[^/]+$)',
  message:
    'Tests may use the memory adapter and @/platform/testing; only src/app chooses a real one.',
}
// The desktop shell is reached only through the platform port: one folder knows Tauri.
const tauriOnly = {
  regex: '^@tauri-apps/',
  message: 'Only src/platform/tauri talks to Tauri; the rest of the app uses the Platform port.',
}
const appShell = {
  regex: '^@/app(/|$)',
  message: 'Only src/main.tsx and src/app itself may import the app shell.',
}
// The MCP server is a program of its own (`npm run build:mcp`), run by Node: nothing of the app
// imports it, and its SDK stays in it.
const mcpOnly = [
  { regex: '^@/mcp(/|$)', message: 'src/mcp is the MCP server; the app does not import it.' },
  { regex: '^@modelcontextprotocol/', message: 'Only src/mcp uses the MCP SDK.' },
]
// The Node adapter uses Node's file system: only the server (and platform's own tests) take it.
// The example content (src/samples) is a development tool: only src/app loads it, on demand (the
// palette's command in development, the Mac probe build), so nothing else of the app may reach it.
const samplesFromAppOnly = {
  regex: '^@/samples(/|$)',
  message: 'src/samples is example content for development: only src/app loads it.',
}
const nodeOnly = {
  regex: '^@/platform/node(/|$)',
  message: 'Only src/mcp and src/platform use the Node adapter; it does not run in a page.',
}

function restrictImports(files, patterns, { tauri = false, mcp = false, node = false } = {}) {
  return {
    files,
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            parentRelative,
            ...(tauri ? [] : [tauriOnly]),
            ...(mcp ? [] : mcpOnly),
            ...(mcp || node ? [] : [nodeOnly]),
            ...patterns,
          ],
        },
      ],
    },
  }
}

// no-restricted-imports cannot see dynamic import(), so project modules must be imported statically
// wherever a boundary applies.
const noDynamicProjectImports = {
  'no-restricted-syntax': [
    'error',
    {
      selector: 'ImportExpression > Literal.source[value=/^@\\u002F|(^|\\u002F)\\.\\.(\\u002F|$)/]',
      message: 'Import project modules statically so the boundary rules can check them.',
    },
    {
      selector: 'ImportExpression > :not(Literal).source',
      message: 'Dynamic import() needs a string literal so the boundary rules can check it.',
    },
  ],
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const featuresDir = join(import.meta.dirname, 'src', 'features')
const featureNames = existsSync(featuresDir)
  ? readdirSync(featuresDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
  : []

export default defineConfig(
  includeIgnoreFile(join(import.meta.dirname, '.gitignore')),

  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      'no-restricted-imports': 'off',
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat['recommended-latest']],
  },
  // Scripts the Mac app's probe build runs inside its window (scripts/macos-probe).
  {
    files: ['scripts/macos-probe/*.js'],
    languageOptions: {
      sourceType: 'script',
      globals: Object.fromEntries(
        [
          'window',
          'document',
          'location',
          'performance',
          'setTimeout',
          'getComputedStyle',
          'URL',
          'URLSearchParams',
          'Blob',
          'Image',
          'atob',
        ].map((name) => [name, 'readonly']),
      ),
    },
  },

  // Example plugins: classic scripts run in a plugin's worker, where `iztu` is the app's API
  // (src/plugins/api.d.ts).
  {
    files: ['examples/plugins/**/*.js'],
    languageOptions: {
      sourceType: 'script',
      globals: { iztu: 'readonly' },
    },
  },

  // The marketing site is a project of its own (Astro, its own package.json and checks: see
  // site/README.md); the app's rules and TypeScript projects do not cover it.
  { ignores: ['site/**'] },
  // Example vaults of released versions: data (their solutions are a person's code), never linted.
  { ignores: ['src/vault/testing/compat/*/tree/**'] },

  restrictImports(['src/**/*.{ts,tsx}'], []),
  restrictImports(['src/platform/**/*.{ts,tsx}'], [appShell, samplesFromAppOnly], { node: true }),
  restrictImports(['src/platform/tauri/**/*.{ts,tsx}'], [appShell, samplesFromAppOnly], {
    tauri: true,
    node: true,
  }),
  {
    ...restrictImports(['src/**/*.{ts,tsx}'], [platformAdapter, appShell, samplesFromAppOnly]),
    ignores: ['src/main.tsx', 'src/app/**', 'src/platform/**', 'src/mcp/**'],
  },
  // The MCP server: the vault's domain code over the Node adapter, and nothing of the app.
  restrictImports(
    ['src/mcp/**/*.{ts,tsx}'],
    [
      {
        regex: '^@/(?!mcp(/|$)|vault(/|$)|platform/(types|node/[^/]+)$)',
        message:
          'src/mcp may only import from itself, @/vault, @/platform/types and @/platform/node.',
      },
      {
        regex: '^react(-dom)?(/|$)',
        message: 'src/mcp has no UI and must not depend on React.',
      },
    ],
    { mcp: true },
  ),
  {
    ...restrictImports(
      ['src/mcp/**/*.test.ts', 'src/mcp/testing/**/*.ts'],
      [
        {
          regex: '^@/(?!mcp(/|$)|vault(/|$)|platform/(types|node/[^/]+|memory/memory)$)',
          message: 'Tests of src/mcp may also use the memory adapter, nothing else of the app.',
        },
      ],
      { mcp: true },
    ),
  },
  restrictImports(
    ['src/ui/**/*.{ts,tsx}'],
    [{ regex: '^@/(?!ui(/|$))', message: 'src/ui must not import anything else from src/.' }],
  ),
  restrictImports(
    ['src/vault/**/*.{ts,tsx}'],
    [
      {
        regex: '^@/(?!vault(/|$)|platform/types$)',
        message: 'src/vault may only import from itself and @/platform/types.',
      },
      {
        regex: '^react(-dom)?(/|$)',
        message: 'src/vault is pure domain code and must not depend on React.',
      },
    ],
  ),
  // Tests of the domain run against the in-memory adapter and the shared contract helpers;
  // production code in src/vault still sees only the port.
  restrictImports(
    ['src/vault/**/*.test.{ts,tsx}'],
    [
      {
        regex: '^@/(?!vault(/|$)|platform/(types|memory/memory|testing/[^/]+)$)',
        message:
          'Tests in src/vault may also use the memory adapter and @/platform/testing, nothing else.',
      },
      {
        regex: '^react(-dom)?(/|$)',
        message: 'src/vault is pure domain code and must not depend on React.',
      },
    ],
  ),
  // The compatibility test opens the example vaults of released versions from disk, as the MCP
  // server does: it alone of the domain's tests also takes the Node folder adapter.
  restrictImports(
    ['src/vault/compat.test.ts'],
    [
      {
        regex: '^@/(?!vault(/|$)|platform/(types|memory/memory|testing/[^/]+|node/folder)$)',
        message:
          'The compatibility test may also use the Node folder adapter, nothing else of the platform.',
      },
      {
        regex: '^react(-dom)?(/|$)',
        message: 'src/vault is pure domain code and must not depend on React.',
      },
    ],
    { node: true },
  ),
  // The code runner is bundled into its sandbox: it may only borrow types from the vault, never
  // code. The rest of the app reaches it through its entry point.
  {
    files: ['src/runner/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            parentRelative,
            {
              regex: '^@/(?!runner(/|$)|vault$)',
              message: 'src/runner imports nothing from the app except types from @/vault.',
            },
            {
              regex: '^@/vault$',
              allowTypeImports: true,
              message: 'src/runner may import types from @/vault, never code.',
            },
            {
              regex: '^react(-dom)?(/|$)',
              message: 'src/runner has no UI and must not depend on React.',
            },
          ],
        },
      ],
    },
  },
  // Plugins' host is the runner's sibling: its frame and worker are bundled into the sandbox, and
  // it borrows nothing of the app (types from the vault at most). The app reaches it through its
  // entry point, on demand.
  {
    files: ['src/plugins/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            parentRelative,
            {
              regex: '^@/(?!plugins(/|$)|vault$)',
              message: 'src/plugins imports nothing from the app except types from @/vault.',
            },
            {
              regex: '^@/vault$',
              allowTypeImports: true,
              message: 'src/plugins may import types from @/vault, never code.',
            },
            {
              regex: '^react(-dom)?(/|$)',
              message: 'src/plugins has no UI and must not depend on React.',
            },
          ],
        },
      ],
    },
  },
  // The kernel is what the shell and the modules share: the command registry and, later, the module
  // contract and the ports the shell implements. It knows neither the app, nor a feature, nor the
  // open vault; from the vault it borrows types only.
  restrictImports(
    ['src/kernel/**/*.{ts,tsx}'],
    [
      {
        regex: '^@/(?!kernel(/|$)|ui(/|$)|platform/types$|vault$)',
        message:
          'src/kernel may only import from itself, @/ui, @/platform/types and types from @/vault.',
      },
      {
        regex: '^@/vault$',
        allowTypeImports: true,
        message: 'src/kernel may import types from @/vault, never code.',
      },
    ],
  ),
  restrictImports(
    ['src/kernel/**/*.test.{ts,tsx}'],
    [
      {
        regex: '^@/(?!kernel(/|$)|ui(/|$)|platform/(types|memory/memory|testing/[^/]+)$|vault$)',
        message:
          'Tests in src/kernel may also use the memory adapter and @/platform/testing, nothing else.',
      },
      {
        regex: '^@/vault$',
        allowTypeImports: true,
        message: 'Tests in src/kernel may import types from @/vault, never code.',
      },
    ],
  ),
  {
    files: ['src/**/*.{ts,tsx}', 'e2e/**/*.ts', 'dev/**/*.{ts,tsx}'],
    ignores: ['src/runner/**', 'src/plugins/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^@/runner/',
              message: "Use the code runner through '@/runner' only.",
            },
            {
              regex: '^@/plugins/',
              message: "Use plugins through '@/plugins' only.",
            },
          ],
        },
      ],
      // The plugin API's global exists in a plugin's worker only (src/plugins/api.d.ts).
      'no-restricted-globals': [
        'error',
        { name: 'iztu', message: 'iztu is the plugin API, defined in plugin workers only.' },
      ],
    },
  },
  // The development page of primitives shows src/ui and nothing else of the app.
  restrictImports(
    ['dev/primitives/**/*.tsx'],
    [{ regex: '^@/(?!ui(/|$))', message: 'The primitives page only shows src/ui.' }],
  ),
  // The open vault and the hooks features reach it through; src/app injects the platform.
  restrictImports(
    ['src/session/**/*.{ts,tsx}'],
    [
      {
        regex: '^@/(?!session(/|$)|vault(/|$)|platform/types$)',
        message: 'src/session may only import from itself, @/vault and @/platform/types.',
      },
    ],
  ),
  restrictImports(
    ['src/session/**/*.test.{ts,tsx}'],
    [
      {
        regex: '^@/(?!session(/|$)|vault(/|$)|platform/(types|memory/memory|testing/[^/]+)$)',
        message:
          'Tests in src/session may also use the memory adapter and @/platform/testing, nothing else.',
      },
    ],
  ),
  // The example content writes a vault through the domain alone, as a person's files would be: it
  // knows every area's format (it is not the app's core) but nothing of the app, the platform or
  // the screens.
  restrictImports(
    ['src/samples/**/*.{ts,tsx}'],
    [
      {
        regex: '^@/(?!vault(/|$)|platform/types$)',
        message: 'src/samples may only import from itself, @/vault and @/platform/types.',
      },
      {
        regex: '^react(-dom)?(/|$)',
        message: 'src/samples writes files and must not depend on React.',
      },
    ],
  ),
  restrictImports(
    ['src/samples/**/*.test.{ts,tsx}'],
    [
      {
        regex: '^@/(?!vault(/|$)|platform/(types|memory/memory|testing/[^/]+)$)',
        message:
          'Tests in src/samples may also use the memory adapter and @/platform/testing, nothing else.',
      },
    ],
  ),
  {
    files: ['src/vault/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...[
          'window',
          'document',
          'navigator',
          'location',
          'localStorage',
          'sessionStorage',
          'indexedDB',
        ].map((name) => ({
          name,
          message: 'src/vault is pure domain code and must not touch the DOM.',
        })),
      ],
    },
  },
  ...featureNames.map((name) =>
    restrictImports(
      [`src/features/${name}/**/*.{ts,tsx}`],
      [
        {
          regex: `^@/features/(?!${escapeRegExp(name)}(/|$))`,
          message:
            'Features must not import other features. Integrate through src/kernel or src/app.',
        },
        platformAdapter,
        appShell,
        samplesFromAppOnly,
      ],
    ),
  ),
  ...featureNames.map((name) =>
    restrictImports(
      [`src/features/${name}/**/*.test.{ts,tsx}`],
      [
        {
          regex: `^@/features/(?!${escapeRegExp(name)}(/|$))`,
          message:
            'Features must not import other features. Integrate through src/kernel or src/app.',
        },
        platformAdapterInTests,
        appShell,
        samplesFromAppOnly,
      ],
    ),
  ),
  {
    files: [
      'src/ui/**/*.{ts,tsx}',
      'src/vault/**/*.{ts,tsx}',
      'src/mcp/**/*.{ts,tsx}',
      'src/session/**/*.{ts,tsx}',
      'src/kernel/**/*.{ts,tsx}',
      'src/features/**/*.{ts,tsx}',
      'src/samples/**/*.{ts,tsx}',
    ],
    rules: noDynamicProjectImports,
  },
)
