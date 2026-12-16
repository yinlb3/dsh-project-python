import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const name = 'dsh-project-python'
export const inject = ['shellEnv', 'systemPrompt', 'workingDirectory']

const INTERPRETER_CANDIDATES = process.platform === 'win32'
  ? ['Scripts/python.exe', 'bin/python']
  : ['bin/python3', 'bin/python', 'Scripts/python.exe']

const SHIM_COMMANDS = [
  { name: 'python', args: '' },
  { name: 'python3', args: '' },
  { name: 'pip', args: '-m pip' },
  { name: 'pip3', args: '-m pip' },
]

const RESERVED_TOOL_NAMES = new Set(['python', 'python3', 'pip', 'pip3'])
const TOOL_NAME_PATTERN = /^[A-Za-z0-9_.+-]+$/

function isFile(file) {
  try {
    return fs.statSync(file).isFile()
  } catch {
    return false
  }
}

function isDirectory(directory) {
  try {
    return fs.statSync(directory).isDirectory()
  } catch {
    return false
  }
}

function normalizeOptions(config) {
  const rawFallback = config?.fallbackInterpreters
  const fallbackInterpreters = Array.isArray(rawFallback)
    ? rawFallback
    : typeof rawFallback === 'string'
      ? [rawFallback]
      : []
  return {
    discoverVscodeSettings: config?.discoverVscodeSettings !== false,
    discoverProjectVenvs: config?.discoverProjectVenvs !== false,
    pathShim: config?.pathShim !== false,
    toolShims: config?.toolShims !== false,
    fallbackInterpreters: fallbackInterpreters.filter((value) => typeof value === 'string' && value.trim() !== ''),
  }
}

function expandInterpreterPath(value, cwd) {
  if (typeof value !== 'string') return undefined
  let result = value.trim()
  if (result === '') return undefined
  result = result.replaceAll('${workspaceFolder}', cwd)
  if (result === '~') {
    result = os.homedir()
  } else if (result.startsWith('~/') || result.startsWith('~\\')) {
    result = path.join(os.homedir(), result.slice(2))
  }
  if (!path.isAbsolute(result)) result = path.resolve(cwd, result)
  return result
}

function stripJsonc(text) {
  let withoutComments = ''
  let inString = false
  let quote = ''
  let escaped = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (inString) {
      withoutComments += char
      if (escaped) {
        escaped = false
      } else if (char === '\\') {
        escaped = true
      } else if (char === quote) {
        inString = false
      }
      continue
    }
    if (char === '"' || char === "'") {
      inString = true
      quote = char
      withoutComments += char
      continue
    }
    if (char === '/' && text[index + 1] === '/') {
      while (index < text.length && text[index] !== '\n' && text[index] !== '\r') index += 1
      withoutComments += '\n'
      continue
    }
    if (char === '/' && text[index + 1] === '*') {
      index += 2
      while (index < text.length && !(text[index] === '*' && text[index + 1] === '/')) index += 1
      index += 1
      continue
    }
    withoutComments += char
  }

  let cleaned = ''
  inString = false
  quote = ''
  escaped = false
  for (let index = 0; index < withoutComments.length; index += 1) {
    const char = withoutComments[index]
    if (inString) {
      cleaned += char
      if (escaped) {
        escaped = false
      } else if (char === '\\') {
        escaped = true
      } else if (char === quote) {
        inString = false
      }
      continue
    }
    if (char === '"' || char === "'") {
      inString = true
      quote = char
      cleaned += char
      continue
    }
    if (char === ',') {
      let next = index + 1
      while (next < withoutComments.length && /\s/.test(withoutComments[next])) next += 1
      if (withoutComments[next] === '}' || withoutComments[next] === ']') continue
    }
    cleaned += char
  }
  return cleaned
}

function readVscodeInterpreter(cwd, options) {
  if (!options.discoverVscodeSettings) return undefined
  let text
  try {
    text = fs.readFileSync(path.join(cwd, '.vscode', 'settings.json'), 'utf8')
  } catch {
    return undefined
  }
  let settings
  try {
    settings = JSON.parse(stripJsonc(text))
  } catch {
    return undefined
  }
  const value = settings['python.defaultInterpreterPath'] ?? settings['python.pythonPath']
  const candidate = expandInterpreterPath(value, cwd)
  return candidate !== undefined && isFile(candidate) ? candidate : undefined
}

function readProjectVenvInterpreter(cwd, options) {
  if (!options.discoverProjectVenvs) return undefined
  for (const directory of ['.venv', 'venv', '.env']) {
    for (const relative of INTERPRETER_CANDIDATES) {
      const candidate = path.join(cwd, directory, relative)
      if (isFile(candidate)) return candidate
    }
  }
  return undefined
}

function readFallbackInterpreter(cwd, options) {
  for (const value of options.fallbackInterpreters) {
    const candidate = expandInterpreterPath(value, cwd)
    if (candidate !== undefined && isFile(candidate)) return candidate
  }
  return undefined
}

function resolveInterpreter(cwd, options) {
  if (typeof cwd !== 'string' || cwd === '') return undefined
  try {
    return readVscodeInterpreter(cwd, options)
      ?? readProjectVenvInterpreter(cwd, options)
      ?? readFallbackInterpreter(cwd, options)
  } catch {
    return undefined
  }
}

function dshHome() {
  return process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
}

function normalizeForCompare(value) {
  const normalized = path.normalize(value)
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized
}

function findPathVariable(shimDirectory) {
  const current = process.env.PATH || process.env.Path || ''
  const extensions = process.platform === 'win32' ? ['.exe', '.com', '.cmd', '.bat'] : ['']
  for (const rawDirectory of current.split(path.delimiter)) {
    const directory = rawDirectory.trim()
    if (directory === '') continue
    const absolute = path.resolve(directory)
    if (normalizeForCompare(absolute) === normalizeForCompare(shimDirectory)) continue
    if (process.platform === 'win32' && /[\\/]windowsapps$/i.test(absolute)) continue
    for (const extension of extensions) {
      const candidate = path.join(absolute, `python${extension}`)
      if (isFile(candidate)) return candidate
    }
  }
  return undefined
}

function setManagedPath(directories, add) {
  const managed = new Set(directories.map(normalizeForCompare))
  const current = process.env.PATH || ''
  const entries = current
    .split(path.delimiter)
    .filter((entry) => entry !== '' && !managed.has(normalizeForCompare(entry)))
  if (add) entries.unshift(...directories)
  process.env.PATH = entries.join(path.delimiter)
}

function scriptsDirectory(interpreter) {
  const directory = path.dirname(interpreter)
  if (process.platform === 'win32') {
    if (path.basename(directory).toLowerCase() === 'scripts') return directory
    const scripts = path.join(directory, 'Scripts')
    return isDirectory(scripts) ? scripts : undefined
  }
  if (path.basename(directory) === 'bin') return directory
  const bin = path.join(directory, 'bin')
  return isDirectory(bin) ? bin : undefined
}

function collectToolNames(directory) {
  const names = new Set()
  let entries
  try {
    entries = fs.readdirSync(directory, { withFileTypes: true })
  } catch {
    return names
  }
  for (const entry of entries) {
    if (!entry.isFile() && !entry.isSymbolicLink()) continue
    let toolName
    if (process.platform === 'win32') {
      const extension = ['.exe', '.bat', '.cmd'].find((candidate) => entry.name.toLowerCase().endsWith(candidate))
      if (extension === undefined) continue
      toolName = entry.name.slice(0, -extension.length).toLowerCase()
    } else {
      try {
        if ((fs.statSync(path.join(directory, entry.name)).mode & 0o111) === 0) continue
      } catch {
        continue
      }
      toolName = entry.name
    }
    if (!TOOL_NAME_PATTERN.test(toolName)) continue
    if (RESERVED_TOOL_NAMES.has(toolName.toLowerCase())) continue
    names.add(toolName)
  }
  return names
}

function batchQuote(value) {
  return '"' + value.replaceAll('"', '""') + '"'
}

function batchCommand(executable, interpreterArguments) {
  return [executable, interpreterArguments, '%*'].filter((part) => part !== '').join(' ')
}

function windowsShim(interpreterArguments, fallback) {
  const lines = [
    '@echo off',
    'if defined DSH_PYTHON goto dsh_project_python_use_dsh',
  ]
  if (fallback !== undefined) {
    lines.push(`if exist ${batchQuote(fallback)} goto dsh_project_python_use_fallback`)
  }
  lines.push(
    'goto dsh_project_python_missing',
    ':dsh_project_python_use_dsh',
    batchCommand('"%DSH_PYTHON%"', interpreterArguments),
    'exit /b %ERRORLEVEL%',
    ':dsh_project_python_use_fallback',
  )
  if (fallback !== undefined) {
    lines.push(batchCommand(batchQuote(fallback), interpreterArguments), 'exit /b %ERRORLEVEL%')
  } else {
    lines.push('goto dsh_project_python_missing')
  }
  lines.push(
    ':dsh_project_python_missing',
    'echo DSH project Python interpreter is not available for this session. 1>&2',
    'exit /b 9009',
  )
  return lines.join('\r\n') + '\r\n'
}

function windowsToolShim(toolName) {
  const lines = [
    '@echo off',
    'if not defined DSH_PYTHON goto dsh_project_python_tool_missing',
    'for %%I in ("%DSH_PYTHON%") do set "DSH_PYTHON_DIR=%%~dpI"',
  ]
  const locations = [
    { label: 'dsh_project_python_tool_dir', prefix: '%DSH_PYTHON_DIR%' + toolName },
    { label: 'dsh_project_python_tool_scripts', prefix: '%DSH_PYTHON_DIR%Scripts\\' + toolName },
  ]
  for (const location of locations) {
    for (const extension of ['.exe', '.bat', '.cmd']) {
      lines.push(`if exist "${location.prefix}${extension}" goto ${location.label}_${extension.slice(1)}`)
    }
  }
  lines.push('goto dsh_project_python_tool_missing')
  for (const location of locations) {
    for (const extension of ['.exe', '.bat', '.cmd']) {
      lines.push(
        `:${location.label}_${extension.slice(1)}`,
        `"${location.prefix}${extension}" %*`,
        'exit /b %ERRORLEVEL%',
      )
    }
  }
  lines.push(
    ':dsh_project_python_tool_missing',
    `echo DSH: the selected Python environment does not provide "${toolName}". 1>&2`,
    'exit /b 9009',
  )
  return lines.join('\r\n') + '\r\n'
}

function shellQuote(value) {
  return "'" + value.replaceAll("'", "'\\''") + "'"
}

function posixShim(interpreterArguments, fallback) {
  const argumentsSuffix = interpreterArguments === '' ? '' : ` ${interpreterArguments}`
  const lines = [
    '#!/bin/sh',
    'if [ -n "$DSH_PYTHON" ]; then',
    `  exec "$DSH_PYTHON"${argumentsSuffix} "$@"`,
    'fi',
  ]
  if (fallback !== undefined) {
    lines.push(
      `if [ -x ${shellQuote(fallback)} ]; then`,
      `  exec ${shellQuote(fallback)}${argumentsSuffix} "$@"`,
      'fi',
    )
  }
  lines.push(
    'echo "DSH project Python interpreter is not available for this session." >&2',
    'exit 127',
  )
  return lines.join('\n') + '\n'
}

function posixToolShim(toolName) {
  return [
    '#!/bin/sh',
    'if [ -z "$DSH_PYTHON" ]; then',
    '  echo "DSH: the selected Python environment is not available." >&2',
    '  exit 127',
    'fi',
    'directory=$(dirname "$DSH_PYTHON")',
    `if [ -x "$directory/${toolName}" ]; then`,
    `  exec "$directory/${toolName}" "$@"`,
    'fi',
    `if [ -x "$directory/bin/${toolName}" ]; then`,
    `  exec "$directory/bin/${toolName}" "$@"`,
    'fi',
    `echo "DSH: the selected Python environment does not provide ${toolName}." >&2`,
    'exit 127',
  ].join('\n') + '\n'
}

function writeShims(shimDirectory, fallback) {
  fs.mkdirSync(shimDirectory, { recursive: true })
  for (const { name: commandName, args } of SHIM_COMMANDS) {
    const filename = process.platform === 'win32' ? `${commandName}.cmd` : commandName
    const content = process.platform === 'win32' ? windowsShim(args, fallback) : posixShim(args, fallback)
    fs.writeFileSync(path.join(shimDirectory, filename), content, { encoding: 'utf8', mode: 0o755 })
  }
}

function writeToolShim(shimDirectory, toolName) {
  const filename = process.platform === 'win32' ? `${toolName}.cmd` : toolName
  const content = process.platform === 'win32' ? windowsToolShim(toolName) : posixToolShim(toolName)
  fs.writeFileSync(path.join(shimDirectory, filename), content, { encoding: 'utf8', mode: 0o755 })
}

function ensureToolShims(shimDirectory, interpreter, knownToolShims) {
  const directory = scriptsDirectory(interpreter)
  if (directory === undefined) return
  for (const toolName of collectToolNames(directory)) {
    if (knownToolShims.has(toolName)) continue
    writeToolShim(shimDirectory, toolName)
    knownToolShims.add(toolName)
  }
}

export function apply(ctx, config = {}) {
  const options = normalizeOptions(config)
  const knownToolShims = new Set()
  const log = (message) => {
    try {
      ctx.logger?.warn?.(message)
    } catch {
      // The logger is optional.
    }
  }

  const sessionDirectory = (agent) => {
    const session = agent?.session
    if (session === undefined) return undefined
    try {
      const current = ctx.workingDirectory.get(session)
      if (typeof current === 'string' && current !== '') return current
    } catch {
      // Fall back to the session header below.
    }
    const recorded = session.header?.cwd
    return typeof recorded === 'string' && recorded !== '' ? recorded : undefined
  }

  ctx.effect(() => {
    let disposeShim
    let shimActive = false
    let activeShimDirectory

    if (options.pathShim) {
      try {
        const shimDirectory = path.join(dshHome(), 'dsh-project-python', 'shim')
        writeShims(shimDirectory, findPathVariable(shimDirectory))
        activeShimDirectory = shimDirectory
        shimActive = true
        if (options.toolShims) {
          for (const value of options.fallbackInterpreters) {
            const interpreter = expandInterpreterPath(value, process.cwd())
            if (interpreter === undefined || !isFile(interpreter)) continue
            try {
              ensureToolShims(shimDirectory, interpreter, knownToolShims)
            } catch (error) {
              log(`dsh-project-python: tool shim setup failed for ${interpreter}: ${String(error)}`)
            }
          }
        }
        setManagedPath([shimDirectory], true)
        disposeShim = () => setManagedPath([shimDirectory], false)
      } catch (error) {
        log(`dsh-project-python: PATH shim setup failed: ${String(error)}`)
      }
    }

    const disposeEnvironment = ctx.shellEnv.register({
      name: 'project-python',
      variables: {
        DSH_PYTHON: {
          description: 'Absolute path of the Python interpreter selected for the Session current project directory.',
        },
      },
      resolve(execution) {
        const cwd = sessionDirectory(execution.agent)
        const interpreter = cwd === undefined ? undefined : resolveInterpreter(cwd, options)
        if (interpreter !== undefined && activeShimDirectory !== undefined && options.toolShims) {
          try {
            ensureToolShims(activeShimDirectory, interpreter, knownToolShims)
          } catch (error) {
            log(`dsh-project-python: tool shim setup failed for ${interpreter}: ${String(error)}`)
          }
        }
        return interpreter === undefined ? {} : { DSH_PYTHON: interpreter }
      },
    })

    const toolsNote = shimActive && options.toolShims
      ? ' Console tools installed in the selected Python environment (for example ipython) are shimmed too and follow the same interpreter choice.'
      : ''
    const promptText = shimActive
      ? 'Python: when a project interpreter is available, `python`, `python3`, `pip`, and `pip3` in shell calls resolve to it through a PATH shim, and `DSH_PYTHON` (PowerShell `$env:DSH_PYTHON`, bash `$DSH_PYTHON`) holds its path.' + toolsNote + ' Prefer running Python scripts for data and Office work over reading raw data into the conversation.'
      : 'Python: when `DSH_PYTHON` is set in the shell environment, run Python with that interpreter (PowerShell: `& $env:DSH_PYTHON script.py`; bash: `"$DSH_PYTHON" script.py`).' + toolsNote + ' Prefer running Python scripts for data and Office work over reading raw data into the conversation.'

    const disposePrompt = ctx.systemPrompt.section({
      name: 'project-python',
      order: 121,
      text: promptText,
      retirement: 'The project Python interpreter variable is no longer provided. Its guidance no longer applies.',
    })

    return () => {
      disposePrompt()
      disposeEnvironment()
      disposeShim?.()
    }
  })
}