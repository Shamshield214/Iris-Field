import assert from "node:assert/strict"
import { test } from "node:test"
import {
  FIELD_PERIOD,
  PAIR_DT,
  RELAX_RATE,
  diagnose,
  fluxField,
  hyperbolicExact,
  hyperbolicField,
  integrateIdeal,
  pushClock,
  runSeries,
  seededPair,
  startClock,
  stepClock,
  stepEuler,
  stepRelax,
  scienceFrameDt,
  takeSteps,
  toroidal,
  visualFrameDt,
  type Phase,
} from "./compare.ts"
import { EM_DT } from "./em-pic.ts"
import { PIC_DT } from "./pic.ts"
import { CHARGE_DT } from "./plane-wave.ts"
import { waveDt } from "./wave.ts"

test("minimum image is the short periodic arc", () => {
  const box = FIELD_PERIOD.flux
  const direct = Math.hypot(1.58 - 0.02, 0)
  const image = toroidal(0.02, 0.4, 1.58, 0.4, box)
  assert.ok(direct > 1)
  assert.ok(Math.abs(image - (box - 1.56)) < 1e-12)
  const diag = diagnose(
    [{ x: 0.02, y: 0.4, vx: 0, vy: 0 }],
    [{ x: 1.58, y: 0.4, vx: 0, vy: 0 }],
    fluxField,
    0,
    box,
  )
  assert.ok(Math.abs(diag.sepMean - image) < 1e-12)
  assert.ok(diag.sepMax < 0.1)
})

test("different render schedules finish on the same seeded state", () => {
  const box = FIELD_PERIOD.flux
  const lambda = RELAX_RATE.flux
  const start = seededPair(6, 214, box, fluxField, 0)
  const run = (frames: number[]) => {
    const clock = startClock(start)
    for (const frame of frames) pushClock(clock, frame, fluxField, lambda, box, PAIR_DT, 64)
    return clock
  }
  const single = run([PAIR_DT * 8])
  const doubles = run(Array.from({ length: 4 }, () => PAIR_DT * 2))
  const ones = run(Array.from({ length: 8 }, () => PAIR_DT))
  assert.deepEqual(single.ideal, doubles.ideal)
  assert.deepEqual(single.relax, ones.relax)
  assert.equal(single.time, ones.time)
  assert.equal(single.acc, 0)
  const paused = startClock(start)
  assert.equal(pushClock(paused, 0, fluxField, lambda, box), 0)
  assert.equal(paused.time, 0)
  pushClock(paused, PAIR_DT / 2, fluxField, lambda, box)
  assert.equal(paused.time, 0)
  stepClock(paused, fluxField, lambda, box)
  assert.equal(paused.time, PAIR_DT)
  assert.equal(paused.acc, PAIR_DT / 2)
})

test("a capped frame keeps unused time as backlog", () => {
  const box = FIELD_PERIOD.flux
  const clock = startClock(seededPair(1, 1, box, fluxField, 0))
  pushClock(clock, PAIR_DT * 10, fluxField, RELAX_RATE.flux, box, PAIR_DT, 4)
  assert.equal(clock.time, PAIR_DT * 4)
  assert.ok(Math.abs(clock.acc - PAIR_DT * 6) < 1e-12)
})

test("series records separation, alignment and slip", () => {
  const box = FIELD_PERIOD.flux
  const start = seededPair(8, 214, box, fluxField, 0)
  const series = runSeries(fluxField, start, PAIR_DT, 64, RELAX_RATE.flux, box, 16)
  assert.equal(series.length, 5)
  assert.equal(series[0].sepMean, 0)
  assert.equal(series[0].slip, 0)
  assert.ok(series[4].t > series[1].t)
  assert.ok(series[4].sepMean > 0)
  assert.ok(series[4].sepMax >= series[4].sepMean)
  assert.ok(series[4].alignIdeal > 0.999)
  console.log("series-end", series[series.length - 1])
})

test("hyperbolic flow matches the closed form", () => {
  const end = 0.5
  const counts = [25, 50, 100, 200]
  const exact = hyperbolicExact(0.3, -0.2, end)
  const errors: number[] = []
  for (const steps of counts) {
    const dt = end / steps
    const got = integrateIdeal(
      hyperbolicField,
      { x: 0.3, y: -0.2, vx: -0.2, vy: 0.3 },
      0,
      dt,
      steps,
      null,
    )
    errors.push(Math.hypot(got.x - exact.x, got.y - exact.y))
  }
  const order = Math.log(errors[1] / errors[2]) / Math.log(2)
  console.log("hyperbolic-heun", counts.map((steps, i) => [end / steps, errors[i]]), "order", order)
  assert.ok(errors[2] < errors[1] * 0.3)
  assert.ok(order > 1.9 && order < 2.1)
})

test("stronger relaxation approaches the passive tracer, then the Euler limit", () => {
  const end = 0.4
  const dt = 0.001
  const steps = Math.round(end / dt)
  const start: Phase = { x: 0.3, y: -0.2, vx: -0.2, vy: 0.3 }
  const rates = [1, 2, 4, 8, 16, 32]
  const gaps: number[] = []
  for (const lambda of rates) {
    let ideal = { ...start }
    let relax = { ...start }
    let t = 0
    for (let n = 0; n < steps; n++) {
      ideal = integrateIdeal(hyperbolicField, ideal, t, dt, 1, null)
      relax = stepRelax(hyperbolicField, relax, t, dt, lambda, null)
      t += dt
    }
    gaps.push(Math.hypot(ideal.x - relax.x, ideal.y - relax.y))
  }
  console.log("lambda-gap", rates.map((lambda, i) => [lambda, gaps[i]]))
  for (let i = 1; i < gaps.length; i++) assert.ok(gaps[i] < gaps[i - 1])
  assert.ok(gaps[gaps.length - 1] < gaps[0] * 0.25)

  let euler = { ...start }
  let stiff = { ...start }
  let t = 0
  for (let n = 0; n < steps; n++) {
    euler = stepEuler(hyperbolicField, euler, t, dt, null)
    stiff = stepRelax(hyperbolicField, stiff, t, dt, 400, null)
    t += dt
  }
  const toEuler = Math.hypot(euler.x - stiff.x, euler.y - stiff.y)
  console.log("lambda-400-vs-euler", toEuler)
  assert.ok(toEuler < 1e-3)
})

test("a manual step is one native timestep, and reduced motion does not dilate science", () => {
  const native = [EM_DT, PIC_DT, CHARGE_DT, waveDt()]
  for (const dt of native) {
    const starved = takeSteps(0, PAIR_DT, dt, 4)
    const once = takeSteps(0, dt, dt, 4)
    assert.equal(starved.steps, 0, `pair interval must not finish ${dt}`)
    assert.equal(once.steps, 1)
    assert.ok(Math.abs(once.acc) < 1e-12)
  }
  const frame = 0.016
  assert.equal(scienceFrameDt(frame), frame)
  assert.ok(Math.abs(visualFrameDt(frame, true) - frame * 0.35) < 1e-15)
  assert.equal(visualFrameDt(frame, false), frame)
})
