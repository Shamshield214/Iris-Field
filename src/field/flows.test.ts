import assert from "node:assert/strict"
import { test } from "node:test"
import { lorentzPush, memoryStep } from "./dynamics.ts"
import { fluxFlow, lorentzField, psiFlux, shearFlow, type Sample } from "./flows.ts"

function blank(): Sample {
  return { x: 0, y: 0, scalar: 0 }
}

function maxAbsDiv(
  flow: (u: number, v: number, t: number, out: Sample) => Sample,
  times: number[],
) {
  const e = 1e-4
  let max = 0
  const outA = blank()
  const outB = blank()
  for (const t of times) {
    for (let iu = 0; iu <= 8; iu++) {
      for (let iv = 0; iv <= 8; iv++) {
        const u = iu * 0.35
        const v = iv * 0.35
        flow(u + e, v, t, outA)
        flow(u - e, v, t, outB)
        const dx = (outA.x - outB.x) / (2 * e)
        flow(u, v + e, t, outA)
        flow(u, v - e, t, outB)
        const dy = (outA.y - outB.y) / (2 * e)
        max = Math.max(max, Math.abs(dx + dy))
      }
    }
  }
  return max
}

function maxAbsCurlE(times: number[]) {
  const e = 1e-4
  let max = 0
  const outA = blank()
  const outB = blank()
  for (const t of times) {
    for (let iu = 0; iu <= 8; iu++) {
      for (let iv = 0; iv <= 8; iv++) {
        const u = iu * 0.35
        const v = iv * 0.35
        lorentzField(u + e, v, t, outA)
        lorentzField(u - e, v, t, outB)
        const dEy = (outA.y - outB.y) / (2 * e)
        lorentzField(u, v + e, t, outA)
        lorentzField(u, v - e, t, outB)
        const dEx = (outA.x - outB.x) / (2 * e)
        max = Math.max(max, Math.abs(dEy - dEx))
      }
    }
  }
  return max
}

const TIMES = [0, 1.7, 4.2]

test("flux velocity stays close to a stream function", () => {
  const div = maxAbsDiv(fluxFlow, TIMES)
  assert.ok(div < 1e-3, `flux |∇·v| max ${div}`)
  const out = blank()
  const e = 1e-4
  const u = 0.4
  const v = 0.7
  const t = 1.2
  fluxFlow(u, v, t, out)
  const dpsiv = (psiFlux(u, v + e, t) - psiFlux(u, v - e, t)) / (2 * e)
  const dpsiu = (psiFlux(u + e, v, t) - psiFlux(u - e, v, t)) / (2 * e)
  const k = Math.PI * 1.25
  assert.ok(Math.abs(out.x - dpsiv / k) < 5e-3)
  assert.ok(Math.abs(out.y + dpsiu / k) < 5e-3)
})

test("shear velocity is divergence-free", () => {
  const div = maxAbsDiv(shearFlow, TIMES)
  assert.ok(div < 1e-6, `shear |∇·v| max ${div}`)
})

test("prescribed Lorentz electric field is curl-free", () => {
  const curl = maxAbsCurlE(TIMES)
  assert.ok(curl < 1e-6, `lorentz |∇×E| max ${curl}`)
})

test("magnetic rotation preserves speed when E is zero", () => {
  const v0 = Math.hypot(0.4, -0.7)
  const pushed = lorentzPush(0.4, -0.7, 0, 0, 3.2, 0.05)
  assert.ok(Math.abs(Math.hypot(pushed.vx, pushed.vy) - v0) < 1e-12)
})

test("electric kick is E Δt when the magnetic field is zero", () => {
  const pushed = lorentzPush(0.1, -0.2, 0.5, -0.25, 0, 0.02)
  assert.ok(Math.abs(pushed.vx - (0.1 + 0.5 * 0.02)) < 1e-12)
  assert.ok(Math.abs(pushed.vy - (-0.2 + -0.25 * 0.02)) < 1e-12)
})

test("memory kernel matches the exact exponential with v frozen", () => {
  const tau = 0.62
  const dt = 0.01
  const vx = 1.4
  const vy = -0.3
  const stepped = memoryStep(vx, vy, 0.2, -0.1, vx, vy, dt)
  const damp = Math.exp(-dt / tau)
  assert.ok(Math.abs(stepped.mx - (damp * 0.2 + (1 - damp) * vx)) < 1e-12)
  assert.ok(Math.abs(stepped.my - (damp * -0.1 + (1 - damp) * vy)) < 1e-12)
})

test("memory null state stays at rest", () => {
  const stepped = memoryStep(0, 0, 0, 0, 0, 0, 0.016)
  assert.equal(stepped.vx, 0)
  assert.equal(stepped.vy, 0)
  assert.equal(stepped.mx, 0)
  assert.equal(stepped.my, 0)
})
