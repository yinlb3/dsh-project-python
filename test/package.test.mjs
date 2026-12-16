import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))

function readJson(relative) {
  return JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8'))
}

test('package manifest exports and lists every runtime file', () => {
  const manifest = readJson('package.json')
  assert.equal(manifest.name, 'dsh-project-python')
  assert.equal(manifest.private, undefined)
  assert.equal(typeof manifest.version, 'string')
  assert.equal(manifest.type, 'module')
  assert.equal(manifest.license, 'MIT')
  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(typeof manifest.engines.dsh, 'string')
  for (const relative of [
    'index.js',
    'cordis.patch.yml',
    'locale/en.json',
    'locale/zh.json',
    'icon.svg',
    'README.md',
    'README_cn.md',
    'LICENSE',
  ]) {
    assert.equal(
      fs.existsSync(path.join(root, relative)),
      true,
      `missing ${relative}`,
    )
  }
  assert.equal(manifest.exports['.'], './index.js')
  assert.equal(manifest.exports['./locale/*.json'], './locale/*.json')
  assert.equal(manifest.exports['./icon'], './icon.svg')
  for (const entry of [
    'index.js',
    'cordis.patch.yml',
    'locale/*.json',
    'icon.svg',
    'README.md',
    'README_cn.md',
    'LICENSE',
  ]) {
    assert.ok(
      manifest.files.includes(entry),
      `${entry} is missing from package.json files`,
    )
  }
  assert.equal(manifest.scripts.test, 'node --test')
})

test('plugin row matches the package and the plugin exports apply', async () => {
  const manifest = readJson('package.json')
  const patch = fs.readFileSync(path.join(root, 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /id: dsh-project-python/)
  assert.match(patch, new RegExp(`name: ${manifest.name}`))
  const module = await import(pathToFileURL(path.join(root, 'index.js')).href)
  assert.equal(module.name, manifest.name)
  assert.equal(typeof module.apply, 'function')
  assert.ok(Array.isArray(module.inject))
})

test('locale metadata is valid and non-empty', () => {
  for (const locale of ['en', 'zh']) {
    const value = readJson(`locale/${locale}.json`)
    assert.equal(typeof value.meta.title, 'string')
    assert.ok(value.meta.title.length > 0)
    assert.equal(typeof value.meta.description, 'string')
    assert.ok(value.meta.description.length > 0)
  }
})

test('icon is a self-contained 36x36 SVG', () => {
  const icon = fs.readFileSync(path.join(root, 'icon.svg'), 'utf8')
  assert.match(icon, /<svg[^>]*width="36"[^>]*height="36"/)
  assert.equal(
    /<script|<style|<text|<image|foreignObject/i.test(icon),
    false,
  )
})
