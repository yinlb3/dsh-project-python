import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const plugin = await import(pathToFileURL(path.join(root, 'src', 'index.js')).href)
const CMD_EXT = process.platform === 'win32' ? '.cmd' : ''

function makeWorkspace(t) {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'dsh-project-python-'),
  )
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }))
  return directory
}

function makeVenvInterpreter(workspace) {
  const relative = process.platform === 'win32'
    ? path.join('Scripts', 'python.exe')
    : path.join('bin', 'python3')
  const interpreter = path.join(workspace, '.venv', relative)
  fs.mkdirSync(path.dirname(interpreter), { recursive: true })
  fs.writeFileSync(interpreter, '')
  return interpreter
}

function makeCtx(workspace) {
  const state = { shellEnv: undefined, promptSection: undefined, cleanups: [] }
  const ctx = {
    effect(callback) {
      const cleanup = callback()
      state.cleanups.push(typeof cleanup === 'function' ? cleanup : () => {})
    },
    shellEnv: {
      register(definition) {
        state.shellEnv = definition
        return () => { state.shellEnv = undefined }
      },
    },
    systemPrompt: {
      section(section) {
        state.promptSection = section
        return () => { state.promptSection = undefined }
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
  return { ctx, state }
}

function runCleanup(state) {
  for (const cleanup of state.cleanups.splice(0).reverse()) cleanup()
}

function register(workspace, config) {
  const { ctx, state } = makeCtx(workspace)
  plugin.apply(ctx, { pathShim: false, ...config })
  return state.shellEnv
}

function resolveInterpreter(workspace, config) {
  const definition = register(workspace, config)
  return definition.resolve({ agent: { session: {} } }).DSH_PYTHON
}

test('a VS Code interpreter setting wins over project virtual environments', (t) => {
  const workspace = makeWorkspace(t)
  const interpreter = path.join(workspace, 'settings-python')
  fs.writeFileSync(interpreter, '')
  makeVenvInterpreter(workspace)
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
  const venv = makeVenvInterpreter(workspace)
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
  assert.equal(
    resolveInterpreter(workspace, { fallbackInterpreters: fallback }),
    fallback,
  )
})

test('discovery toggles skip their own source', (t) => {
  const workspace = makeWorkspace(t)
  const venv = makeVenvInterpreter(workspace)
  const fallback = path.join(workspace, 'fallback-python')
  fs.writeFileSync(fallback, '')
  fs.mkdirSync(path.join(workspace, '.vscode'))
  fs.writeFileSync(
    path.join(workspace, '.vscode', 'settings.json'),
    '{"python.defaultInterpreterPath": "' + fallback.replaceAll('\\', '/') + '"}',
  )
  assert.equal(
    resolveInterpreter(workspace, { discoverVscodeSettings: false }),
    venv,
  )
  assert.equal(
    resolveInterpreter(workspace, {
      discoverVscodeSettings: false,
      discoverProjectVenvs: false,
      fallbackInterpreters: [fallback],
    }),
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

test('apply refuses to start when a required host service method is missing', (t) => {
  const workspace = makeWorkspace(t)
  for (const mutate of [
    (ctx) => { ctx.shellEnv.register = undefined },
    (ctx) => { ctx.systemPrompt.section = undefined },
    (ctx) => { ctx.workingDirectory.get = undefined },
  ]) {
    const { ctx } = makeCtx(workspace)
    mutate(ctx)
    assert.throws(
      () => plugin.apply(ctx, { pathShim: false }),
      /required host service interfaces are missing/,
    )
  }
})

test('path shim prepends PATH, shims tools, and cleans up on dispose', (t) => {
  const workspace = makeWorkspace(t)
  const dshHome = makeWorkspace(t)
  const interpreter = makeVenvInterpreter(workspace)
  const scriptsDir = path.dirname(interpreter)
  fs.writeFileSync(
    path.join(scriptsDir, process.platform === 'win32' ? 'mytool.exe' : 'mytool'),
    '',
  )
  if (process.platform !== 'win32') {
    fs.chmodSync(path.join(scriptsDir, 'mytool'), 0o755)
  }

  const oldHome = process.env.DSH_HOME
  const oldPath = process.env.PATH
  process.env.DSH_HOME = dshHome
  t.after(() => {
    if (oldHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = oldHome
    process.env.PATH = oldPath
  })

  const { ctx, state } = makeCtx(workspace)
  plugin.apply(ctx, { pathShim: true, toolShims: true })
  const shimDir = path.join(dshHome, 'dsh-project-python', 'shim')
  assert.equal(path.resolve(process.env.PATH.split(path.delimiter)[0]), shimDir)
  for (const command of ['python', 'python3', 'pip', 'pip3']) {
    assert.equal(fs.existsSync(path.join(shimDir, command + CMD_EXT)), true)
  }
  assert.match(state.promptSection.text, /PATH shim/)

  const resolved = state.shellEnv.resolve({ agent: { session: {} } })
  assert.equal(resolved.DSH_PYTHON, interpreter)
  assert.equal(fs.existsSync(path.join(shimDir, 'mytool' + CMD_EXT)), true)

  runCleanup(state)
  assert.equal(state.shellEnv, undefined)
  assert.equal(state.promptSection, undefined)
  assert.equal(
    process.env.PATH.split(path.delimiter).some((entry) => path.resolve(entry) === shimDir),
    false,
  )
})

test('pathShim false injects only DSH_PYTHON and leaves PATH unchanged', (t) => {
  const workspace = makeWorkspace(t)
  const dshHome = makeWorkspace(t)
  makeVenvInterpreter(workspace)
  const oldHome = process.env.DSH_HOME
  const oldPath = process.env.PATH
  process.env.DSH_HOME = dshHome
  t.after(() => {
    if (oldHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = oldHome
    process.env.PATH = oldPath
  })

  const { ctx, state } = makeCtx(workspace)
  plugin.apply(ctx, { pathShim: false })
  assert.equal(process.env.PATH, oldPath)
  assert.equal(fs.existsSync(path.join(dshHome, 'dsh-project-python')), false)
  assert.match(state.promptSection.text, /DSH_PYTHON/)
  runCleanup(state)
  assert.equal(process.env.PATH, oldPath)
})

test('volatile fields update in place via loader/volatile-update and ref subscriptions', (t) => {
  const workspace = makeWorkspace(t)
  const dshHome = makeWorkspace(t)
  makeVenvInterpreter(workspace)
  const fallback = path.join(workspace, 'fallback-python')
  fs.writeFileSync(fallback, '')

  const oldHome = process.env.DSH_HOME
  const oldPath = process.env.PATH
  process.env.DSH_HOME = dshHome
  t.after(() => {
    if (oldHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = oldHome
    process.env.PATH = oldPath
  })

  function volatileRef(initial) {
    let current = initial
    const listeners = new Set()
    return {
      get: () => current,
      set(next) { current = next; for (const fn of [...listeners]) fn() },
      subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
    }
  }

  const refs = {
    discoverVscodeSettings: volatileRef(true),
    discoverProjectVenvs: volatileRef(true),
    pathShim: volatileRef(false),
    toolShims: volatileRef(true),
    fallbackInterpreters: volatileRef([]),
  }
  const listeners = new Map()
  const { ctx, state } = makeCtx(workspace)
  ctx.on = (event, fn) => {
    listeners.set(event, fn)
    return () => listeners.delete(event)
  }

  plugin.apply(ctx, refs)
  const shimDir = path.join(dshHome, 'dsh-project-python', 'shim')
  const pathHasShim = () => process.env.PATH.split(path.delimiter).some((p) => path.resolve(p) === shimDir)
  assert.equal(pathHasShim(), false)
  assert.equal(listeners.has('loader/volatile-update'), true)

  // Mutating ref and firing only loader/volatile-update updates options in place.
  refs.fallbackInterpreters.set([fallback])
  refs.pathShim.set(true)
  listeners.get('loader/volatile-update')()
  assert.equal(pathHasShim(), true)
  assert.equal(
    state.shellEnv.resolve({ agent: { session: {} } }).DSH_PYTHON,
    makeVenvInterpreter(workspace),
  )
  refs.discoverProjectVenvs.set(false)
  refs.discoverVscodeSettings.set(false)
  listeners.get('loader/volatile-update')()
  assert.equal(
    state.shellEnv.resolve({ agent: { session: {} } }).DSH_PYTHON,
    fallback,
  )
  assert.match(state.promptSection.text, /PATH shim/)

  refs.pathShim.set(false)
  listeners.get('loader/volatile-update')()
  assert.equal(pathHasShim(), false)
  assert.doesNotMatch(state.promptSection.text, /through a PATH shim/)

  runCleanup(state)
  assert.equal(listeners.has('loader/volatile-update'), false)
  assert.equal(pathHasShim(), false)
})
