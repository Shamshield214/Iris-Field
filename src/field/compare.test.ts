import assert from "node:assert/strict"
import { test } from "node:test"
import {
  FIELD_PERIOD,
  RELAX_RATE,
  clonePhases,
  fluxField,
  integrateIdeal,
  integrateRelax,
  maxFluxDivergence,
  rotationExact,
  rotationField,
  runPair,
  seededPair,
  shearField,
  uniformField,
  uniformRelaxExact,
  type Phase,
} from "./compare.ts"

function order(coarse: number, fine: number, dtRatio = 2) {
  return Math.log(coarse / fine) / Math.log(dtRatio)
}

test("uniform field, identical start: the two rules stay together", () => {
  const field = uniformField(1)
  const start: Phase[] = [{ x: 0.2, y: -0.4, vx: 1, vy: 0 }]
  const report = runPair(field, start, 0, 0.05, 20, RELAX_RATE.flux, null)
  assert.ok(report.separationMax < 1e-12, `separation ${report.separationMax}`)
  assert.ok(Math.abs(report.ideal[0].x - 1.2) < 1e-12)
  assert.ok(Math.abs(report.alignIdeal - 1) < 1e-12)
  assert.ok(Math.abs(report.alignRelax - 1) < 1e-12)
})

test("relaxation from rest matches the uniform analytical solution as dt shrinks", () => {
  const field = uniformField(1)
  const lambda = RELAX_RATE.flux
  const end = 1
  const dts = [0.05, 0.025, 0.0125, 0.00625]
  const exact = uniformRelaxExact(0.2, end, lambda, 1)
  const errors: number[] = []
  for (const dt of dts) {
    const steps = Math.round(end / dt)
    const got = integrateRelax(field, { x: 0.2, y: 0, vx: 0, vy: 0 }, 0, dt, steps, lambda, null)
    errors.push(Math.abs(got.x - exact.x))
    assert.ok(Math.abs(got.vx - exact.v) < 1e-9)
  }
  for (let i = 1; i < errors.length; i++) {
    assert.ok(errors[i] < errors[i - 1], `${errors[i]} should be under ${errors[i - 1]}`)
  }
  const p = order(errors[0], errors[1])
  console.log("uniform-relax-x-error", dts.map((dt, i) => [dt, errors[i]]), "order", p)
  assert.ok(p > 0.8 && p < 1.2, `expected first-order position, got ${p}`)
})

test("passive rotation converges toward the circle", () => {
  const omega = 1
  const field = rotationField(omega)
  const end = Math.PI * 2
  const exact = rotationExact(1, 0, omega, end)
  const counts = [40, 80, 160, 320]
  const errors: number[] = []
  for (const steps of counts) {
    const dt = end / steps
    const got = integrateIdeal(field, { x: 1, y: 0, vx: 0, vy: -omega }, 0, dt, steps, null)
    errors.push(Math.hypot(got.x - exact.x, got.y - exact.y))
  }
  for (let i = 1; i < errors.length; i++) assert.ok(errors[i] < errors[i - 1] * 0.3)
  const p = order(errors[1], errors[2])
  console.log(
    "rotation-heun-error",
    counts.map((steps, i) => [end / steps, errors[i]]),
    "order",
    p,
  )
  assert.ok(p > 1.9 && p < 2.1, `expected Heun order 2, got ${p}`)
})

test("flux pair is deterministic and the rules separate", () => {
  const box = FIELD_PERIOD.flux
  const start = seededPair(12, 214, box, fluxField, 0)
  const again = seededPair(12, 214, box, fluxField, 0)
  assert.deepEqual(again, start)
  const dt = 0.01
  const steps = 150
  const a = runPair(fluxField, start, 0, dt, steps, RELAX_RATE.flux, box)
  const b = runPair(fluxField, clonePhases(start), 0, dt, steps, RELAX_RATE.flux, box)
  assert.equal(a.separationMean, b.separationMean)
  assert.ok(a.separationMean > 1e-4, `separation ${a.separationMean}`)
  assert.ok(a.alignIdeal > 0.999)
  console.log("flux-pair", {
    dt,
    T: dt * steps,
    separationMean: a.separationMean,
    separationMax: a.separationMax,
    alignIdeal: a.alignIdeal,
    alignRelax: a.alignRelax,
  })
})

test("flux timestep convergence of each rule against a fine run", () => {
  const box = FIELD_PERIOD.flux
  const start = seededPair(1, 7, box, fluxField, 0)[0]
  const end = 0.5
  const fineDt = 0.001
  const fineSteps = Math.round(end / fineDt)
  const idealFine = integrateIdeal(fluxField, start, 0, fineDt, fineSteps, box)
  const relaxFine = integrateRelax(fluxField, start, 0, fineDt, fineSteps, RELAX_RATE.flux, box)
  const dts = [0.05, 0.025, 0.0125]
  const idealErr: number[] = []
  const relaxErr: number[] = []
  for (const dt of dts) {
    const steps = Math.round(end / dt)
    const ideal = integrateIdeal(fluxField, start, 0, dt, steps, box)
    const relax = integrateRelax(fluxField, start, 0, dt, steps, RELAX_RATE.flux, box)
    idealErr.push(Math.hypot(ideal.x - idealFine.x, ideal.y - idealFine.y))
    relaxErr.push(Math.hypot(relax.x - relaxFine.x, relax.y - relaxFine.y))
  }
  console.log("flux-dt", { dts, idealErr, relaxErr, idealOrder: order(idealErr[0], idealErr[1]), relaxOrder: order(relaxErr[0], relaxErr[1]) })
  assert.ok(idealErr[1] < idealErr[0])
  assert.ok(idealErr[2] < idealErr[1])
  assert.ok(relaxErr[1] < relaxErr[0])
  assert.ok(relaxErr[2] < relaxErr[1])
})

test("shear pair uses the same seed and a different rate", () => {
  const box = FIELD_PERIOD.shear
  const start = seededPair(8, 214, box, shearField, 0)
  const report = runPair(shearField, start, 0, 0.02, 50, RELAX_RATE.shear, box)
  console.log("shear-pair", {
    separationMean: report.separationMean,
    separationMax: report.separationMax,
    alignIdeal: report.alignIdeal,
    alignRelax: report.alignRelax,
  })
  assert.ok(report.separationMean > 0)
  assert.ok(report.alignIdeal > 0.999)
})

test("flux divergence stencil tightens", () => {
  const probe = 1e-6
  const widths = [1e-2, 1e-3, 2e-3, 1e-4]
  const rows = widths.map((eps) => ({ eps, div: maxFluxDivergence(eps, probe) }))
  console.log("stencil", rows)
  const at1e2 = rows.find((row) => row.eps === 1e-2)!.div
  const at1e3 = rows.find((row) => row.eps === 1e-3)!.div
  const at1e4 = rows.find((row) => row.eps === 1e-4)!.div
  assert.ok(at1e3 < at1e2)
  assert.ok(at1e4 < at1e3)
})
