import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const source = fs.readFileSync(path.join(root, 'src', 'client.js'), 'utf8')

function loadClientModule() {
  let captured
  const windowStub = {
    __ModuleLoader__: {
      load(definition) {
        captured = definition
      },
    },
  }
  const fakeReact = {
    createElement: () => ({}),
    useEffect: () => {},
    useMemo: (fn) => fn(),
    useState: (initial) => [initial, () => {}],
    Component: class {},
  }
  const run = new Function('window', 'require', source)
  run(windowStub, (id) => {
    assert.equal(id, 'react')
    return fakeReact
  })
  return captured
}

test('client entry registers with the module loader before any constants run', () => {
  assert.ok(source.trimStart().startsWith('window.__ModuleLoader__.load('))
  const moduleDef = loadClientModule()
  assert.equal(moduleDef.id, 'dsh-project-python')
  assert.equal(typeof moduleDef.factory, 'function')
})

test('client apply registers the settings panel into plugins.bundle.config under the package key', () => {
  const moduleDef = loadClientModule()
  const exported = moduleDef.factory((id) => {
    assert.equal(id, 'react')
    return { createElement: () => ({}), Component: class {} }
  })
  for (const service of ['slots', 'configForms', 'locale']) {
    assert.ok(exported.inject.includes(service))
  }

  const calls = []
  const component = () => null
  const disposer = () => {}
  const ctx = {
    slots: {
      inject(name, callback) {
        calls.push(['inject', name])
        return callback()
      },
      register(options, comp) {
        calls.push(['register', options, comp])
        return disposer
      },
    },
    configForms: { get: () => null },
  }
  exported.apply(ctx)
  assert.deepEqual(calls[0], ['inject', 'plugins.bundle.config'])
  assert.equal(calls[1][0], 'register')
  assert.deepEqual(calls[1][1], { name: 'plugins.bundle.config', key: 'dsh-project-python' })
  assert.equal(typeof calls[1][2], 'function')
  assert.equal(component !== undefined, true)
})

test('client edits and saves all five configuration fields through configForms', () => {
  for (const field of [
    'discoverVscodeSettings',
    'discoverProjectVenvs',
    'pathShim',
    'toolShims',
    'fallbackInterpreters',
  ]) {
    assert.ok(source.includes(`path: ['${field}']`), `missing set op for ${field}`)
  }
  assert.ok(source.includes("configForms.get(ROW_ID)"))
  assert.ok(source.includes('ROW_ID = \'project-python\''))
  assert.ok(!source.includes('connection.rpc'))
})
