import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const { Config } = await import(pathToFileURL(path.join(root, 'src', 'index.js')).href)

const DEFAULTS = {
  discoverVscodeSettings: true,
  discoverProjectVenvs: true,
  pathShim: true,
  toolShims: true,
  fallbackInterpreters: [],
}

function unwrapValue(value) {
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      item !== null && typeof item === 'object' && typeof item.get === 'function' ? item.get() : item,
    ]),
  )
}

test('Config fills defaults through Standard Schema validation as volatile refs', () => {
  const result = Config['~standard'].validate({})
  assert.equal('then' in result, false)
  assert.equal(result.issues, undefined)
  assert.deepEqual(unwrapValue(result.value), DEFAULTS)
})

test('Config accepts overrides and merges defaults', () => {
  const result = Config['~standard'].validate({
    pathShim: false,
    fallbackInterpreters: ['C:/Python312/python.exe'],
  })
  assert.equal(result.issues, undefined)
  assert.deepEqual(unwrapValue(result.value), {
    ...DEFAULTS,
    pathShim: false,
    fallbackInterpreters: ['C:/Python312/python.exe'],
  })
})

test('Config rejects wrong field types with issues', () => {
  for (const candidate of [
    { pathShim: 'yes' },
    { toolShims: 1 },
    { discoverVscodeSettings: 'no' },
    { fallbackInterpreters: 'not-an-array' },
  ]) {
    const result = Config['~standard'].validate(candidate)
    assert.ok(Array.isArray(result.issues) && result.issues.length > 0)
  }
  const reset = Config['~standard'].validate({ discoverVscodeSettings: null })
  assert.equal(reset.issues, undefined)
  assert.equal(reset.value.discoverVscodeSettings.get(), true)
})

test('Config serializes all five fields with defaults and descriptions for the form', () => {
  const json = Config.toJSON()
  const entries = Object.values(json.refs).filter(
    (node) => node.type === 'object' && node.dict,
  )
  assert.equal(entries.length, 1)
  assert.deepEqual(Object.keys(entries[0].dict).sort(), Object.keys(DEFAULTS).sort())
  for (const [key, refId] of Object.entries(entries[0].dict)) {
    const field = json.refs[refId]
    assert.deepEqual(field.meta.default, DEFAULTS[key])
    assert.equal(field.meta.volatile, true)
    assert.equal(typeof field.meta.description, 'string')
    assert.ok(field.meta.description.length > 0)
  }
})
