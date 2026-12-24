import assert from "node:assert/strict"
import { test } from "node:test"
import {
  createStandingWave,
  interference,
  resonanceAmplitude,
  standing,
  stepOscillator,
  stepWave,
  waveDt,
  waveError,
} from "./wave.ts"

test("two traveling waves sum to the standing wave", () => {
  for (const t of [0, 0.3, 1.1]) {
    for (const x of [0, 0.4, 2.2]) {
      assert.ok(Math.abs(interference(x, t) - standing(x, t)) < 1e-12)
    }
  }
})

test("periodic wave tracks phase and converges", () => {
  const errors: number[] = []
  for (const count of [32, 64, 128]) {
    const state = createStandingWave(count)
    const dt = waveDt(count)
    const steps = Math.round(1 / dt)
    for (let n = 0; n < steps; n++) stepWave(state, dt)
    errors.push(waveError(state))
  }
  const order = Math.log(errors[0] / errors[1]) / Math.log(2)
  console.log("wave-l2", [32, 64, 128].map((count, i) => [count, errors[i]]), "order", order)
  assert.ok(errors[1] < errors[0])
  assert.ok(errors[2] < errors[1])
  assert.ok(order > 1.5)
})

test("driven oscillator peaks at resonance", () => {
  const omega0 = 1
  const zeta = 0.05
  const drive = 1
  const omegas = [0.7, 0.85, 1, 1.15, 1.3]
  const measured: number[] = []
  for (const omega of omegas) {
    let y = 0
    let v = 0
    let t = 0
    const dt = 0.002
    const settle = Math.round(140 / dt)
    for (let n = 0; n < settle; n++) {
      const next = stepOscillator(y, v, t, dt, omega0, zeta, omega, drive)
      y = next.y
      v = next.v
      t += dt
    }
    let peak = 0
    const period = Math.round((2 * Math.PI) / omega / dt)
    for (let n = 0; n < period; n++) {
      const next = stepOscillator(y, v, t, dt, omega0, zeta, omega, drive)
      y = next.y
      v = next.v
      t += dt
      peak = Math.max(peak, Math.abs(y))
    }
    measured.push(peak)
  }
  const formula = omegas.map((omega) => resonanceAmplitude(omega0, zeta, omega, drive))
  console.log("resonance", omegas.map((omega, i) => [omega, measured[i], formula[i]]))
  const peakAt = measured.indexOf(Math.max(...measured))
  assert.equal(omegas[peakAt], 1)
  assert.ok(Math.abs(measured[2] - formula[2]) / formula[2] < 0.02)
})
