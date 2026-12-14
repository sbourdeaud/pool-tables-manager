import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { test } from 'node:test'

// Vite copies frontend/public (its default publicDir) into backend/public on build, and the build output
// is committed. Static assets must therefore live in frontend/public and match their committed copies.
const source = new URL('../public/', import.meta.url)
const output = new URL('../../backend/public/', import.meta.url)

async function files(dir, prefix = '') {
  const out = []
  for (const entry of await readdir(new URL(prefix, dir), { withFileTypes: true })) {
    const path = prefix + entry.name
    if (entry.isDirectory()) out.push(...await files(dir, `${path}/`))
    else out.push(path)
  }
  return out
}

test('every frontend/public file is committed unchanged in backend/public', async () => {
  const paths = await files(source)
  assert.ok(paths.length > 0)
  for (const path of paths) {
    const built = await readFile(new URL(path, output)).catch(() => null)
    assert.ok(built, `${path} is missing from backend/public: rebuild the frontend`)
    assert.ok(built.equals(await readFile(new URL(path, source))), `${path} differs between frontend/public and backend/public`)
  }
})

test('built-in table backgrounds and animations live in frontend/public', async () => {
  const backgrounds = new Set(await files(source, 'table-backgrounds/'))
  for (const name of ['american', 'english-pool', 'snooker', 'carom', 'pyramid']) {
    assert.ok(backgrounds.has(`table-backgrounds/table-${name}.png`), `table-${name}.png`)
    assert.ok(backgrounds.has(`table-backgrounds/table-${name}.webm`), `table-${name}.webm`)
  }
})
