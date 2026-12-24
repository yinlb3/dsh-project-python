import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const INTERPRETER_CANDIDATES = process.platform === 'win32'
  ? ['Scripts/python.exe', 'bin/python']
  : ['bin/python3', 'bin/python', 'Scripts/python.exe']

export function isFile(file) {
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

export function expandInterpreterPath(value, cwd) {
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

export function resolveInterpreter(cwd, options) {
  if (typeof cwd !== 'string' || cwd === '') return undefined
  try {
    return readVscodeInterpreter(cwd, options)
      ?? readProjectVenvInterpreter(cwd, options)
      ?? readFallbackInterpreter(cwd, options)
  } catch {
    return undefined
  }
}

export { isDirectory }
