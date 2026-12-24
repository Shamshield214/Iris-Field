import assert from "node:assert/strict"
import { test } from "node:test"
import {
  cloneFrozen,
  cosineCoeff,
  createPic,
  energyError,
  fft,
  gather,
  leapfrogFrequency,
  leapfrogUniform,
  meanSeparation,
  poisson,
  sineCoeff,
  stepPic,
  twoStreamGrowth,
  twoStreamMode,
  twoStreamOmega2,
  type PicState,
} from "./pic.ts"

function rhoCosine(ng: number, length: number) {
  const rho = new Float64Array(ng)
  const k = (Math.PI * 2) / length
  const dx = length / ng
  for (let j = 0; j < ng; j++) rho[j] = Math.cos(k * j * dx)
  return rho
}

function run(state: PicState, dt: number, end: number) {
  const steps = Math.round(end / dt)
  for (let n = 0; n < steps; n++) stepPic(state, dt)
  return state
}

test("fft round-trips a real grid", () => {
  const n = 32
  const re = new Float64Array(n)
  const im = new Float64Array(n)
  for (let j = 0; j < n; j++) re[j] = Math.cos((Math.PI * 2 * j) / n) + 0.3 * Math.sin((Math.PI * 4 * j) / n)
  const copy = re.slice()
  fft(re, im, false)
  fft(re, im, true)
  let worst = 0
  for (let j = 0; j < n; j++) worst = Math.max(worst, Math.abs(re[j] - copy[j]), Math.abs(im[j]))
  assert.ok(worst < 1e-12, `fft round trip ${worst}`)
})

test("periodic Poisson meets the three-point Gauss law and the continuum field", () => {
  const length = Math.PI * 2
  const counts = [16, 32, 64, 128]
  const errors: number[] = []
  for (const ng of counts) {
    const state = createPic("equilibrium", { ng, ppc: 4, L: length, dt: 0.05 })
    state.rho = rhoCosine(ng, length)
    poisson(state)
    const dx = length / ng
    const k = (Math.PI * 2) / length
    let worst = 0
    for (let j = 0; j < ng; j++) {
      const exact = Math.sin(k * j * dx) / k
      worst = Math.max(worst, Math.abs(state.eNode[j] - exact))
    }
    errors.push(worst)
    assert.ok(state.gauss < 1e-10, `gauss ${state.gauss}`)
  }
  const order = Math.log(errors[1] / errors[2]) / Math.log(2)
  console.log("poisson-continuum", counts.map((ng, i) => [ng, errors[i]]), "order", order)
  assert.ok(order > 1.9 && order < 2.2)
  assert.ok(errors[3] < errors[0] * 0.02)
})

test("cloud-in-cell quiet start is neutral and has no field", () => {
  const state = createPic("equilibrium", { ng: 32, ppc: 8, dt: 0.05 })
  assert.ok(state.neutrality < 1e-12, `neutrality ${state.neutrality}`)
  assert.ok(state.gauss < 1e-10, `gauss ${state.gauss}`)
  let eMax = 0
  for (const e of state.eNode) eMax = Math.max(eMax, Math.abs(e))
  assert.ok(eMax < 1e-10, `E ${eMax}`)
  assert.ok(Math.abs(state.kinetic) < 1e-18)
  assert.ok(Math.abs(state.field) < 1e-18)
})

test("uniform acceleration leapfrog matches the parabola", () => {
  const accel = 0.2
  const dt = 1 / 64
  const steps = 64
  const started = -accel * dt * 0.5
  const got = leapfrogUniform(0, started, accel, dt, steps)
  assert.ok(Math.abs(got.x - 0.5 * accel) < 1e-12, `x ${got.x}`)
})

test("cold uniform equilibrium does not move or grow a field", () => {
  const dt = 0.05
  const state = createPic("equilibrium", { ng: 32, ppc: 8, dt })
  const x0 = state.x.slice()
  run(state, dt, 5)
  let worst = 0
  for (let p = 0; p < x0.length; p++) worst = Math.max(worst, Math.abs(state.x[p] - x0[p]), Math.abs(state.v[p]))
  let eMax = 0
  for (const e of state.eNode) eMax = Math.max(eMax, Math.abs(e))
  console.log("equilibrium", { worst, eMax, gauss: state.gauss, neutrality: state.neutrality, energy: energyError(state) })
  assert.ok(worst < 1e-10)
  assert.ok(eMax < 1e-10)
  assert.ok(state.gauss < 1e-10)
  assert.ok(state.neutrality < 1e-12)
  assert.ok(energyError(state) < 1e-12)
})

test("a drifting neutral beam stays uniform", () => {
  const dt = 0.05
  const v0 = 0.3
  const state = createPic("drift", { ng: 32, ppc: 4, dt, v0 })
  const end = 1.6
  run(state, dt, end)
  const shift = v0 * end
  let worst = 0
  const n = state.x.length
  for (let p = 0; p < n; p++) {
    const x0 = ((p + 0.5) * state.L) / n
    let d = Math.abs(wrapDelta(state.x[p], x0 + shift, state.L))
    worst = Math.max(worst, d, Math.abs(state.v[p] - v0))
  }
  let eMax = 0
  for (const e of state.eNode) eMax = Math.max(eMax, Math.abs(e))
  console.log("drift", { worst, eMax, gauss: state.gauss })
  assert.ok(worst < 1e-9)
  assert.ok(eMax < 1e-9)
  assert.ok(state.gauss < 1e-10)
})

function wrapDelta(x: number, target: number, length: number) {
  let d = x - target
  d = d - length * Math.round(d / length)
  return d
}

test("harmonic leapfrog frequency matches the closed form", () => {
  const dt = 0.1
  const omega = 1
  let x = 0.2
  let v = omega * omega * x * dt * 0.5
  const samples: { t: number; s: number }[] = []
  const steps = Math.round(40 / dt)
  for (let n = 0; n < steps; n++) {
    samples.push({ t: n * dt, s: x })
    const accel = -omega * omega * x
    v += accel * dt
    x += v * dt
  }
  const measured = frequencyFrom(samples)
  const expected = leapfrogFrequency(omega, dt)
  console.log("harmonic", { measured, expected })
  assert.ok(Math.abs(measured - expected) < 1e-3)
})

function frequencyFrom(samples: { t: number; s: number }[]) {
  const crossings: number[] = []
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1]
    const b = samples[i]
    if (a.s === 0 || a.s * b.s < 0) {
      const frac = a.s / (a.s - b.s)
      crossings.push(a.t + frac * (b.t - a.t))
    }
  }
  assert.ok(crossings.length >= 4, `crossings ${crossings.length}`)
  let sum = 0
  let n = 0
  for (let i = 1; i < crossings.length; i++) {
    sum += crossings[i] - crossings[i - 1]
    n += 1
  }
  return Math.PI / (sum / n)
}

function oscillationFrequency(ng: number, dt: number, amplitude = 0.01, ppc = 8, end = 40) {
  const state = createPic("oscillation", { ng, ppc, dt, amplitude })
  const samples: { t: number; s: number }[] = []
  const steps = Math.round(end / dt)
  let worstNeut = state.neutrality
  let worstGauss = state.gauss
  for (let n = 0; n < steps; n++) {
    samples.push({ t: state.time, s: sineCoeff(state.eNode) })
    stepPic(state, dt)
    worstNeut = Math.max(worstNeut, state.neutrality)
    worstGauss = Math.max(worstGauss, state.gauss)
  }
  return { omega: frequencyFrom(samples), state, worstNeut, worstGauss, initial: samples[0].s }
}

test("cold plasma oscillation converges toward the plasma frequency", () => {
  const fine = oscillationFrequency(128, 0.02)
  const times = [0.2, 0.1, 0.05, 0.025].map((dt) => {
    const row = oscillationFrequency(128, dt)
    return { dt, omega: row.omega, leap: leapfrogFrequency(1, dt), gap: Math.abs(row.omega - 1) }
  })
  const grids = [16, 32, 64, 128].map((ng) => {
    const row = oscillationFrequency(ng, 0.02)
    return { ng, omega: row.omega, gap: Math.abs(row.omega - 1) }
  })
  const few = oscillationFrequency(64, 0.05, 0.01, 4, 24)
  const many = oscillationFrequency(64, 0.05, 0.01, 32, 24)
  const gridOrder = Math.log(grids[1].gap / grids[2].gap) / Math.log(2)
  console.log("osc-time", times)
  console.log("osc-grid", grids, "order", gridOrder)
  console.log("osc-ppc", { ppc4: few.omega, ppc32: many.omega })
  console.log("osc-fine", { omega: fine.omega, neut: fine.worstNeut, gauss: fine.worstGauss, e0: fine.initial })
  assert.ok(fine.worstNeut < 1e-10)
  assert.ok(fine.worstGauss < 1e-8)
  assert.ok(Math.abs(fine.initial - 0.01) < 0.001)
  for (const row of times) assert.ok(Math.abs(row.omega - row.leap) < 6e-4)
  assert.ok(gridOrder > 1.8 && gridOrder < 2.3)
  assert.ok(grids[0].gap > 0.01)
  assert.ok(grids[3].gap < 5e-4)
  assert.ok(Math.abs(few.omega - many.omega) < 5e-4)
})

test("particle noise falls as the particle count rises", () => {
  const quiet = createPic("equilibrium", { ng: 32, ppc: 16, dt: 0.05 })
  let quietRms = 0
  for (const r of quiet.rho) quietRms += r * r
  quietRms = Math.sqrt(quietRms / quiet.rho.length)
  const measure = (ppc: number) => {
    let sum = 0
    const seeds = [1, 2, 3, 4]
    for (const seed of seeds) {
      const state = createPic("noise", { ng: 32, ppc, dt: 0.05, seed })
      let acc = 0
      for (const r of state.rho) acc += r * r
      sum += Math.sqrt(acc / state.rho.length)
    }
    return sum / seeds.length
  }
  const coarse = measure(8)
  const fine = measure(32)
  console.log("noise", { quietRms, ppc8: coarse, ppc32: fine, ratio: coarse / fine })
  assert.ok(quietRms < 1e-10)
  assert.ok(coarse > fine * 1.6)
  assert.ok(coarse < fine * 2.4)
})

test("plasma oscillation energy stays bounded over many periods", () => {
  const dt = 0.05
  const state = createPic("oscillation", { ng: 64, ppc: 16, dt, amplitude: 0.01 })
  const u0 = state.total0
  let worst = 0
  const steps = Math.round(100 / dt)
  for (let n = 0; n < steps; n++) {
    stepPic(state, dt)
    worst = Math.max(worst, energyError(state))
  }
  console.log("energy-long", { u0, worst, end: energyError(state), K: state.kinetic, W: state.field, gauss: state.gauss })
  assert.ok(Math.abs(u0) > 1e-8)
  assert.ok(worst < 3e-3)
  assert.ok(state.gauss < 1e-8)
})

test("prescribed initial field diverges from self-consistent feedback", () => {
  const dt = 0.02
  const alpha = 0.01
  const self = createPic("oscillation", { ng: 64, ppc: 8, dt, amplitude: alpha })
  const twin = cloneFrozen(self)
  assert.ok(meanSeparation(self, twin) < 1e-15)
  run(self, dt, 0.5)
  run(twin, dt, 0.5)
  const sepEarly = meanSeparation(self, twin)
  const remain = Math.round(Math.PI / dt) * dt - self.time
  run(self, dt, remain)
  run(twin, dt, remain)
  const sepLate = meanSeparation(self, twin)
  const selfMode = sineCoeff(self.eNode)
  const twinMode = sineCoeff(twin.eNode)
  console.log("feedback", { sepEarly, sepLate, selfMode, twinMode, t: self.time })
  assert.ok(sepEarly < 1e-4)
  assert.ok(sepLate > alpha)
  assert.ok(selfMode < -0.8 * alpha)
  assert.ok(Math.abs(twinMode - selfMode) > alpha)
})

test("two-stream dispersion has the known maximum growth", () => {
  const v0 = Math.sqrt(3 / 8)
  const gamma = twoStreamGrowth(1, v0)
  const branches = twoStreamOmega2(1, v0)
  console.log("dispersion", { gamma, branches, expected: 1 / (2 * Math.sqrt(2)) })
  assert.ok(Math.abs(gamma - 1 / (2 * Math.sqrt(2))) < 1e-12)
  assert.ok(branches.minus < 0)
  assert.ok(branches.plus > 0)
  assert.equal(twoStreamGrowth(1, 2), 0)
  assert.ok(twoStreamOmega2(1, 2).minus > 0)
})

test("two-stream mode grows near the cold-fluid rate", () => {
  const dt = 0.02
  const amplitude = 1e-4
  const v0 = Math.sqrt(3 / 8)
  const state = createPic("twostream", { ng: 128, ppc: 32, dt, amplitude, v0 })
  const mode0 = Math.hypot(sineCoeff(state.eNode), cosineCoeff(state.eNode))
  const samples: { t: number; a: number }[] = []
  const steps = Math.round(28 / dt)
  let worstGauss = state.gauss
  for (let n = 0; n < steps; n++) {
    const a = Math.hypot(sineCoeff(state.eNode), cosineCoeff(state.eNode))
    samples.push({ t: state.time, a })
    stepPic(state, dt)
    worstGauss = Math.max(worstGauss, state.gauss)
  }
  const gamma = fitSlope(samples, 6, 16)
  const expected = twoStreamGrowth((Math.PI * 2) / state.L, v0)
  console.log("two-stream", {
    mode0,
    gamma,
    expected,
    ratio: gamma / expected,
    gauss: worstGauss,
    neutrality: state.neutrality,
    energy: energyError(state),
    aEnd: samples[samples.length - 1].a,
  })
  assert.ok(Math.abs(mode0 / amplitude - 1) < 0.01)
  assert.ok(worstGauss < 1e-8)
  assert.ok(state.neutrality < 1e-9)
  assert.ok(Math.abs(gamma - expected) / expected < 0.03)
  assert.ok(energyError(state) < 2e-3)
  const early = fitSlope(samples, 0.2, 4)
  console.log("two-stream-early", { early, late: gamma, gap: Math.abs(early - gamma) / expected })
  assert.ok(Math.abs(early - gamma) / expected < 0.05, `startup ${early} late ${gamma}`)
})

test("the two-stream velocity keeps the Doppler term", () => {
  const k = 1
  const v0 = Math.sqrt(3 / 8)
  const amplitude = 1e-4
  const x = 0.3
  const plus = twoStreamMode(k, v0, amplitude, x)
  const minus = twoStreamMode(k, -v0, amplitude, x)
  const gamma = twoStreamGrowth(k, v0)
  console.log("doppler", { plus, minus, gamma, gap: plus.vel - gamma * plus.disp })
  assert.ok(Math.abs(plus.vel - gamma * plus.disp) > 1e-7)
  const state = createPic("twostream", { ng: 128, ppc: 32, dt: 0.02, amplitude, v0, L: Math.PI * 2 })
  const half = state.x.length >> 1
  const length = state.L
  let worst = 0
  for (let i = 0; i < half; i++) {
    const x0 = ((i + 0.5) * length) / half
    const expected = twoStreamMode((Math.PI * 2) / length, v0, amplitude, x0)
    const e = gather(state, state.x[i])
    const vEigen = state.v[i] - e * state.dt * 0.5
    worst = Math.max(worst, Math.abs(vEigen - (v0 + expected.vel)))
  }
  console.log("doppler-load", { worst })
  assert.ok(worst < 1e-12, `load ${worst}`)
})

test("the drawn oscillation amplitude is outside the linear energy bound", () => {
  const dt = 0.05
  const steps = Math.round(100 / dt)
  const runWorst = (amplitude: number, ppc: number) => {
    const state = createPic("oscillation", { ng: 64, ppc, dt, amplitude })
    let worst = 0
    let worstGauss = 0
    for (let n = 0; n < steps; n++) {
      stepPic(state, dt)
      worst = Math.max(worst, energyError(state))
      worstGauss = Math.max(worstGauss, state.gauss)
    }
    return { worst, worstGauss, end: energyError(state) }
  }
  const linear = runWorst(0.01, 16)
  const quoted = runWorst(0.05, 16)
  const live = runWorst(0.05, 12)
  console.log("energy-amplitude", { linear, quoted, live })
  assert.ok(linear.worst < 3e-3, `linear ${linear.worst}`)
  assert.ok(quoted.worst > 0.15 && quoted.worst < 0.19, `quoted ${quoted.worst}`)
  assert.ok(live.worst > 0.15 && live.worst < 0.2, `live ${live.worst}`)
  assert.ok(quoted.worstGauss < 1e-8)
  assert.ok(live.worstGauss < 1e-8)
})


function fitSlope(samples: { t: number; a: number }[], t0: number, t1: number) {
  let n = 0
  let st = 0
  let sy = 0
  let stt = 0
  let sty = 0
  for (const sample of samples) {
    if (sample.t < t0 || sample.t > t1 || !(sample.a > 0)) continue
    const y = Math.log(sample.a)
    n += 1
    st += sample.t
    sy += y
    stt += sample.t * sample.t
    sty += sample.t * y
  }
  assert.ok(n > 10, `fit points ${n}`)
  return (n * sty - st * sy) / (n * stt - st * st)
}
