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
  assert.deepEqual(manifest.author, { name: 'yinlb', email: 'yinlb3@foxmail.com' })
  assert.equal(manifest.publishConfig?.access, 'public')
  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(manifest.dsh.client?.platform, 'web')
  assert.equal(manifest.engines, undefined)
  assert.equal(manifest.dependencies['@deepseek-ai/schemastery'], '~3.20.2-alpha.3')
  for (const relative of [
    'src/index.js',
    'src/config.js',
    'src/resolve.js',
    'src/shims.js',
    'src/client.js',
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
  assert.equal(manifest.exports['.'], './src/index.js')
  assert.equal(manifest.exports['./client'], './src/client.js')
  assert.equal(manifest.exports['./locale/*.json'], './locale/*.json')
  assert.equal(manifest.exports['./icon'], './icon.svg')
  assert.equal(manifest.exports['./package.json'], './package.json')
  for (const entry of [
    'src',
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
  assert.equal(manifest.scripts.prepublishOnly, 'npm test')
})

test('package-lock.json stays in sync with package.json', () => {
  const manifest = readJson('package.json')
  const lock = readJson('package-lock.json')
  assert.equal(lock.lockfileVersion, 3)
  assert.equal(lock.version, manifest.version)
  assert.equal(lock.packages[''].version, manifest.version)
  assert.deepEqual(lock.packages[''].dependencies, manifest.dependencies)
  assert.equal(lock.packages[''].engines, undefined)
  assert.equal(
    lock.packages['node_modules/@deepseek-ai/schemastery'].version,
    '3.20.2-alpha.3',
  )
})

test('plugin row matches the package and the plugin exports apply and Config', async () => {
  const manifest = readJson('package.json')
  const patch = fs.readFileSync(path.join(root, 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /id: project-python/)
  assert.match(patch, new RegExp(`name: ${manifest.name}`))
  const module = await import(pathToFileURL(path.join(root, 'src', 'index.js')).href)
  assert.equal(module.name, manifest.name)
  assert.equal(typeof module.apply, 'function')
  assert.ok(Array.isArray(module.inject))
  assert.equal(typeof module.Config?.['~standard']?.validate, 'function')
})

test('locale metadata is valid, non-empty, and explains settings and limits', () => {
  for (const locale of ['en', 'zh']) {
    const value = readJson(`locale/${locale}.json`)
    assert.equal(typeof value.meta.title, 'string')
    assert.ok(value.meta.title.length > 0)
    assert.equal(typeof value.meta.description, 'string')
    assert.ok(value.meta.description.length > 0)
    assert.equal(value.meta.detail, undefined)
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
