import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const plugin = await import(pathToFileURL(path.join(root, 'index.js')).href)

function makeWorkspace(t) {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'dsh-project-python-'),
  )
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }))
  return directory
}

function register(workspace, config) {
  let shellEnv
  const ctx = {
    effect(callback) {
      callback()
    },
    shellEnv: {
      register(definition) {
        shellEnv = definition
        return () => {}
      },
    },
    systemPrompt: {
      section() {
        return () => {}
      },
    },
    workingDirectory: {
      get() {
        return workspace
      },
    },
    logger: {
      warn() {},
    },
  }
  plugin.apply(ctx, { pathShim: false, ...config })
  return shellEnv
}

function resolveInterpreter(workspace, config) {
  const definition = register(workspace, config)
  return definition.resolve({ agent: { session: {} } }).DSH_PYTHON
}

test('a VS Code interpreter setting wins over project virtual environments', (t) => {
  const workspace = makeWorkspace(t)
  const interpreter = path.join(workspace, 'settings-python')
  fs.writeFileSync(interpreter, '')
  const venv = process.platform === 'win32'
    ? path.join(workspace, '.venv', 'Scripts', 'python.exe')
    : path.join(workspace, '.venv', 'bin', 'python3')
  fs.mkdirSync(path.dirname(venv), { recursive: true })
  fs.writeFileSync(venv, '')
  fs.mkdirSync(path.join(workspace, '.vscode'))
  fs.writeFileSync(
    path.join(workspace, '.vscode', 'settings.json'),
    '{\n'
      + '  // Interpreter for this project\n'
      + '  "python.defaultInterpreterPath": "${workspaceFolder}/settings-python",\n'
      + '}\n',
  )
  assert.equal(path.normalize(resolveInterpreter(workspace)), interpreter)
})

test('a project virtual environment is discovered when VS Code settings are absent', (t) => {
  const workspace = makeWorkspace(t)
  const venv = process.platform === 'win32'
    ? path.join(workspace, '.venv', 'Scripts', 'python.exe')
    : path.join(workspace, '.venv', 'bin', 'python3')
  fs.mkdirSync(path.dirname(venv), { recursive: true })
  fs.writeFileSync(venv, '')
  assert.equal(resolveInterpreter(workspace), venv)
})

test('fallbackInterpreters is used when project discovery finds nothing', (t) => {
  const workspace = makeWorkspace(t)
  const fallback = path.join(workspace, 'fallback-python')
  fs.writeFileSync(fallback, '')
  assert.equal(
    resolveInterpreter(workspace, { fallbackInterpreters: [fallback] }),
    fallback,
  )
})

test('no environment variable is injected when no interpreter exists', (t) => {
  const workspace = makeWorkspace(t)
  const definition = register(workspace, {})
  assert.deepEqual(
    definition.resolve({ agent: { session: {} } }),
    {},
  )
})
