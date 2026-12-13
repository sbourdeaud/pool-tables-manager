import assert from 'node:assert/strict'
import { test } from 'node:test'
import { tableBackgroundStyle } from '../src/lib/utils.ts'

test('available tables use a transparent green gradient over the image', () => {
  const style = tableBackgroundStyle('preset-1', 70, false)
  assert.ok(style)
  assert.match(style.backgroundImage, /rgba\(4, 120, 87, 0\.45/)
  assert.match(style.backgroundImage, /rgba\(2, 44, 34, 0\.7\)/)
  assert.match(style.backgroundImage, /url\("\/table-backgrounds\/flag-us\.jpg"\)/)
})

test('occupied tables use a transparent red gradient over the image', () => {
  const style = tableBackgroundStyle('preset-2', 50, true)
  assert.ok(style)
  assert.match(style.backgroundImage, /rgba\(153, 27, 27, 0\.325\)/)
  assert.match(style.backgroundImage, /rgba\(69, 10, 10, 0\.5\)/)
  assert.match(style.backgroundImage, /url\("\/table-backgrounds\/flag-uk\.jpg"\)/)
})

test('uploaded images are cropped to cover the tile', () => {
  const style = tableBackgroundStyle('upload:01234567-89ab-cdef-0123-456789abcdef', 70, false)
  assert.equal(style.backgroundSize, 'cover')
  assert.equal(style.backgroundOrigin, undefined)
})

test('flag and table presets fill an idle-height tile and stay top-aligned on taller tiles', () => {
  for (const [preset, file] of [['preset-1', 'flag-us.jpg'], ['preset-2', 'flag-uk.jpg'], ['preset-3', 'flag-eu.jpg'], ['preset-4', 'flag-fr.jpg'], ['preset-5', 'table-american.png'], ['preset-6', 'table-english-pool.png'], ['preset-7', 'table-snooker.png'], ['preset-8', 'table-carom.png']]) {
    for (const occupied of [false, true]) {
      const style = tableBackgroundStyle(preset, 70, occupied)
      assert.ok(style)
      assert.match(style.backgroundImage, new RegExp(`url\\("/table-backgrounds/${file.replace('.', '\\.')}"\\)`))
      assert.equal(style.backgroundSize, '100% 100%, 100% min(100%, calc(11.5rem + 2px)), 100% 100%')
      assert.equal(style.backgroundPosition, 'center, top, center')
      assert.equal(style.backgroundOrigin, 'border-box')
      assert.equal(style.backgroundRepeat, 'no-repeat')
    }
  }
})

test('table presets show the plain status colour below the image', () => {
  assert.match(tableBackgroundStyle('preset-5', 70, true).backgroundImage, /\), linear-gradient\(to bottom, rgb\(153, 27, 27\), rgb\(69, 10, 10\)\)$/)
  assert.match(tableBackgroundStyle('preset-5', 70, false).backgroundImage, /\), linear-gradient\(to bottom, rgb\(4, 120, 87\), rgb\(2, 44, 34\)\)$/)
})

test('transparency extremes and missing backgrounds are preserved', () => {
  assert.match(tableBackgroundStyle('preset-3', 0, false).backgroundImage, /rgba\(2, 44, 34, 0\)/)
  assert.match(tableBackgroundStyle('preset-3', 100, true).backgroundImage, /rgba\(69, 10, 10, 1\)/)
  assert.equal(tableBackgroundStyle(null, 70, false), undefined)
})
