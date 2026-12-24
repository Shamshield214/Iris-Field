import assert from "node:assert/strict"
import { test } from "node:test"
import {
  LIGHT,
  boris,
  driftVelocity,
  electricWork,
  gyroExact,
  kinetic,
  planeWave,
  quiverVelocity,
  type Charge,
} from "./plane-wave.ts"

function charge(partial: Partial<Charge> = {}): Charge {
  return {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    q: 1,
    m: 1,
    ...partial,
  }
}

test("plane wave keeps the vacuum relations", () => {
  const e0 = 0.02
  for (const t of [0, 0.4, 1.7]) {
    for (const x of [0, 0.3, 2.2]) {
      const wave = planeWave(x, t, e0)
      assert.ok(Math.abs(wave.b.z - wave.e.y / LIGHT) < 1e-15)
      assert.equal(wave.e.x, 0)
      assert.equal(wave.b.x, 0)
      assert.equal(wave.b.y, 0)
      const k = 1 / LIGHT
      const ahead = planeWave(x + 1e-6, t, e0)
      const later = planeWave(x, t + 1e-6, e0)
      const curlZ = (ahead.e.y - wave.e.y) / 1e-6
      const faraday = -(later.b.z - wave.b.z) / 1e-6
      const behind = planeWave(x - 1e-6, t, e0)
      const earlier = planeWave(x, t - 1e-6, e0)
      const ampere = -((ahead.b.z - behind.b.z) / 2e-6) - (later.e.y - earlier.e.y) / 2e-6
      assert.ok(Math.abs(curlZ - faraday) < 1e-6)
      assert.ok(Math.abs(ampere) < 1e-5)
      assert.ok(Math.abs(k - 1) < 1e-15)
    }
  }
})

test("uniform magnetic field keeps speed and converges on the gyro-orbit", () => {
  const magnetic = 1
  const vPerp = 0.1
  const period = Math.PI * 2
  const counts = [32, 64, 128, 256]
  const errors: number[] = []
  let worstSpeed = 0
  for (const steps of counts) {
    const dt = period / steps
    const start = gyroExact(vPerp, 1, -dt / 2)
    let p = charge({ vx: start.vx, vy: start.vy })
    for (let n = 0; n < steps; n++) {
      const before = kinetic(p)
      p = boris(p, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: magnetic }, dt)
      worstSpeed = Math.max(worstSpeed, Math.abs(kinetic(p) - before))
    }
    const exact = gyroExact(vPerp, 1, period)
    errors.push(Math.hypot(p.x - exact.x, p.y - exact.y))
  }
  const order = Math.log(errors[1] / errors[2]) / Math.log(2)
  console.log("gyro", counts.map((steps, i) => [period / steps, errors[i]]), "order", order, "dK", worstSpeed)
  assert.ok(worstSpeed < 1e-12)
  assert.ok(errors[2] < errors[1] * 0.3)
  assert.ok(order > 1.9 && order < 2.2)
})

test("uniform electric field matches the leapfrog parabola and the work", () => {
  const electric = 0.2
  const end = 1
  const dt = 1 / 64
  const steps = Math.round(end / dt)
  let p = charge({ vx: -electric * dt * 0.5 })
  let work = 0
  const k0 = kinetic(p)
  for (let n = 0; n < steps; n++) {
    const e = { x: electric, y: 0, z: 0 }
    const next = boris(p, e, { x: 0, y: 0, z: 0 }, dt)
    work += electricWork(p, next, e, dt)
    p = next
  }
  const xExact = 0.5 * electric * end * end
  const vSync = electric * end
  const kSync = 0.5 * vSync * vSync
  console.log("electric", { x: p.x, xExact, work, dK: kinetic(p) - k0, kSync })
  assert.ok(Math.abs(p.x - xExact) < 1e-12)
  assert.ok(Math.abs(work - (kinetic(p) - k0)) < 1e-12)
  assert.ok(Math.abs(kSync - electric * xExact) < 1e-12)
})

test("crossed fields follow the charge-independent drift", () => {
  const electric = 0.05
  const magnetic = 1
  const drift = driftVelocity(electric, magnetic)
  const end = 2
  const counts = [40, 80, 160, 320]
  const errors: number[] = []
  for (const steps of counts) {
    const dt = end / steps
    let p = charge({ vx: drift.x, vy: drift.y, vz: 0, q: -2, m: 3 })
    let work = 0
    const k0 = kinetic(p)
    for (let n = 0; n < steps; n++) {
      const e = { x: electric, y: 0, z: 0 }
      const b = { x: 0, y: 0, z: magnetic }
      const next = boris(p, e, b, dt)
      work += electricWork(p, next, e, dt)
      p = next
    }
    errors.push(Math.hypot(p.x - drift.x * end, p.y - drift.y * end))
    if (steps === 320) {
      console.log("drift", { y: p.y, yExact: drift.y * end, work, dK: kinetic(p) - k0, q: p.q })
      assert.ok(Math.abs(work) < 1e-8)
      assert.ok(Math.abs(kinetic(p) - k0) < 1e-8)
    }
  }
  const order = Math.log(errors[1] / errors[2]) / Math.log(2)
  console.log("drift-error", counts.map((steps, i) => [end / steps, errors[i]]), "order", order)
  for (const error of errors) assert.ok(error < 1e-12)
})

test("weak plane wave stays near the quiver velocity", () => {
  const end = Math.PI * 2
  const run = (amplitude: number, steps: number) => {
    const dt = end / steps
    let p = charge({ vy: quiverVelocity(amplitude, -dt / 2) })
    let work = 0
    const k0 = kinetic(p)
    for (let n = 0; n < steps; n++) {
      const wave = planeWave(p.x, n * dt, amplitude)
      const next = boris(p, wave.e, wave.b, dt)
      work += electricWork(p, next, wave.e, dt)
      p = next
    }
    return {
      vy: p.vy,
      gap: Math.abs(p.vy - quiverVelocity(amplitude, end - dt / 2)),
      energy: Math.abs(kinetic(p) - k0 - work),
    }
  }
  const fine = [64, 128, 256, 512].map((steps) => run(0.02, steps))
  const quieter = run(0.01, 256)
  console.log(
    "quiver",
    fine.map((row, i) => [Math.PI * 2 / [64, 128, 256, 512][i], row.gap, row.energy]),
    "a0=0.01 gap",
    quieter.gap,
  )
  for (const row of fine) assert.ok(row.energy < 1e-12)
  assert.ok(fine[3].gap < 0.02 * 0.05)
  assert.ok(quieter.gap < fine[2].gap)
})

test("plane-wave Boris converges toward a fine step", () => {
  const amplitude = 0.02
  const end = 1
  const march = (steps: number) => {
    const dt = end / steps
    const wave0 = planeWave(0, 0, amplitude)
    let p = charge({
      vx: -wave0.e.x * dt * 0.5,
      vy: -wave0.e.y * dt * 0.5,
      vz: -wave0.e.z * dt * 0.5,
    })
    for (let n = 0; n < steps; n++) {
      const wave = planeWave(p.x, n * dt, amplitude)
      p = boris(p, wave.e, wave.b, dt)
    }
    return p
  }
  const fine = march(1024)
  const counts = [64, 128, 256]
  const errors = counts.map((steps) => {
    const got = march(steps)
    return Math.hypot(got.x - fine.x, got.y - fine.y)
  })
  const order = Math.log(errors[0] / errors[1]) / Math.log(2)
  console.log("plane-dt", counts.map((steps, i) => [end / steps, errors[i]]), "order", order)
  assert.ok(errors[1] < errors[0])
  assert.ok(errors[2] < errors[1])
  assert.ok(order > 1.5)
})
