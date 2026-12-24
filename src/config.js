import z from '@deepseek-ai/schemastery'

export const OPTION_KEYS = [
  'discoverVscodeSettings',
  'discoverProjectVenvs',
  'pathShim',
  'toolShims',
  'fallbackInterpreters',
]

export const Config = z.object({
  discoverVscodeSettings: z.boolean().default(true).volatile()
    .description('Read python.defaultInterpreterPath or python.pythonPath from the project .vscode/settings.json.'),
  discoverProjectVenvs: z.boolean().default(true).volatile()
    .description('Look for a Python interpreter in .venv, venv, or .env under the Session working directory.'),
  pathShim: z.boolean().default(true).volatile()
    .description('Create and prepend the Python shim directory on the DSH process PATH.'),
  toolShims: z.boolean().default(true).volatile()
    .description('Also shim console tools (such as ipython) from the selected Python environment.'),
  fallbackInterpreters: z.array(z.string()).default([]).volatile()
    .description('Fallback Python interpreter paths, tried in order when project discovery finds nothing.'),
})

function readValue(value) {
  return value !== null && typeof value === 'object' && typeof value.get === 'function'
    ? value.get()
    : value
}

export function normalizeOptions(config) {
  const read = (key) => readValue(config?.[key])
  const rawFallback = read('fallbackInterpreters')
  const fallbackInterpreters = Array.isArray(rawFallback)
    ? rawFallback
    : typeof rawFallback === 'string'
      ? [rawFallback]
      : []
  return {
    discoverVscodeSettings: read('discoverVscodeSettings') !== false,
    discoverProjectVenvs: read('discoverProjectVenvs') !== false,
    pathShim: read('pathShim') !== false,
    toolShims: read('toolShims') !== false,
    fallbackInterpreters: fallbackInterpreters.filter((value) => typeof value === 'string' && value.trim() !== ''),
  }
}
