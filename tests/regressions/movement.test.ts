import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Motion } from '../../apps/web/src/plant/motion.js'
import { Walk } from '../../apps/web/src/plant/access.js'

test('field walking speed is time based, normalized diagonally and bounded by collisions', () => {
  for (const fps of [12, 30, 60, 120]) {
    for (const lateral of [0, 1]) {
      const motion = new Motion()
      const walk = new Walk()
      const p = { x: 0, z: 10, az: 0 }
      for (let i = 0; i < fps; i++) {
        const v = motion.advance(1 / fps, 1, lateral, 0, false, false)
        walk.move(p, 1 / fps, v.w, v.a, false, v.speed)
      }
      assert(Math.abs(Math.hypot(p.x, p.z - 10) - 3.3) < 0.0001)
    }
  }
  const walk = new Walk()
  const p = { x: -3, z: 7, az: 0 }
  for (let i = 0; i < 20; i++) walk.move(p, 0.132, 1, 0, false, 5.6)
  assert(p.z >= 3.32 && p.z < 3.39)
})

test('shift and double tap reach the same sprint and stairs never allow sprint', () => {
  const motion = new Motion()
  const speed = (boost = false, stairs = false) => motion.advance(0.25, 1, 0, 0, stairs, false, boost).speed
  assert.equal(speed(true), 5.6)
  assert.equal(speed(), 3.3)
  motion.pressW(100)
  motion.upW()
  motion.pressW(320)
  assert.equal(speed(), 5.6)
  assert.equal(speed(true, true), 3.3)
  motion.clear()
  assert.equal(motion.advance(0.1, 1, 0, 0, false, true).speed, 2.2)
})
