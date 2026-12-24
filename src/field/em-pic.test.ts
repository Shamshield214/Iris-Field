import assert from "node:assert/strict"
import { test } from "node:test"
import {
  coldDispersion,
  createEmpic,
  cutoffShape,
  emCfl,
  emPlasmaStep,
  energyError,
  fieldCentroid,
  maxAbs,
  meanOf,
  modeCoeff,
  stepEmpic,
  workGap,
  yeeFrequency,
  type EmState,
} from "./em-pic.ts"

function run(state: EmState, dt: number, end: number) {
  const steps = Math.round(end / dt)
  for (let n = 0; n < steps; n++) stepEmpic(state, dt)
  return state
}

function wrapPhase(delta: number) {
  const turn = Math.PI * 2
  return delta - turn * Math.round(delta / turn)
}

test("cold dispersion and the Yee limit sit on the continuum root", () => {
  const k = 1
  assert.ok(Math.abs(coldDispersion(k) - Math.sqrt(2)) < 1e-15)
  const fine = yeeFrequency(k, 1e-3, 1e-4, 1)
  assert.ok(Math.abs(fine - coldDispersion(k)) < 1e-6, `yee ${fine}`)
  assert.ok(emCfl(0.05, 0.02) < 1)
  assert.ok(emPlasmaStep(0.02) < 2)
  assert.ok(Number.isNaN(yeeFrequency(Math.PI / 0.05, 0.05, 0.06, 0)))
})

test("a resolved vacuum mode rides the Yee phase and keeps Gauss", () => {
  const length = Math.PI * 2
  const k = (Math.PI * 2) / length
  const dt = 0.02
  const amp = 0.02
  const state = createEmpic("vacuum", { ng: 64, dt, L: length, amplitude: amp, k })
  const omega = yeeFrequency(k, state.dx, dt, 0)
  assert.ok(emCfl(state.dx, dt) < 1)
  const steps = Math.round((Math.PI * 2) / omega / dt)
  for (let n = 0; n < steps; n++) stepEmpic(state, dt)
  const sine = modeCoeff(state.ey, k, state.dx, true)
  const cosine = modeCoeff(state.ey, k, state.dx, false)
  const phase = Math.atan2(sine, cosine)
  const gap = Math.abs(wrapPhase(phase - omega * state.time))
  const ampNow = Math.hypot(sine, cosine)
  console.log("vacuum-yee", { phase, target: omega * state.time, gap, ampNow, amp, gauss: state.gauss, cfl: emCfl(state.dx, dt) })
  assert.ok(gap < 1e-6, `phase gap ${gap}`)
  assert.ok(Math.abs(ampNow - amp) < 1e-6, `amp ${ampNow}`)
  assert.ok(state.gauss < 1e-12)
})

test("vacuum phase error against c k falls as the grid is refined", () => {
  const length = Math.PI * 2
  const k = (Math.PI * 2) / length
  const counts = [16, 32, 64, 128]
  const errors: number[] = []
  for (const ng of counts) {
    const dx = length / ng
    const dt = dx * 0.4
    const state = createEmpic("vacuum", { ng, dt, L: length, amplitude: 0.01, k })
    const end = 1
    run(state, dt, end)
    const sine = modeCoeff(state.ey, k, state.dx, true)
    const cosine = modeCoeff(state.ey, k, state.dx, false)
    const phase = Math.atan2(sine, cosine)
    errors.push(Math.abs(wrapPhase(phase - k * state.time)))
  }
  const order = Math.log(errors[1] / errors[2]) / Math.log(2)
  console.log("vacuum-continuum", counts.map((ng, i) => [ng, errors[i]]), "order", order)
  assert.ok(errors[3] < errors[0] * 0.1)
  assert.ok(order > 1.5)
})

test("the CFL bound is the difference between a steady Nyquist mode and a growing one", () => {
  const length = Math.PI * 2
  const ng = 32
  const dx = length / ng
  const grow = (cfl: number, steps: number) => {
    const dt = cfl * dx
    const state = createEmpic("vacuum", { ng, dt: dx * 0.5, L: length, amplitude: 0.01 })
    state.dt = dt
    for (let j = 0; j < ng; j++) state.ey[j] = j % 2 === 0 ? 0.01 : -0.01
    state.bz.fill(0)
    state.ex.fill(0)
    for (let n = 0; n < steps; n++) stepEmpic(state, dt)
    return maxAbs(state.ey) / 0.01
  }
  const stable = grow(0.5, 80)
  const unstable = grow(1.2, 40)
  console.log("cfl", { stable, unstable, limit: 1 })
  assert.ok(stable < 1.05, `stable ${stable}`)
  assert.ok(unstable > 2, `unstable ${unstable}`)
})

test("a right-going packet moves at c", () => {
  const length = 8
  const sigma = 0.55
  const dt = 0.01
  const state = createEmpic("packet", { ng: 160, dt, L: length, amplitude: 0.2, sigma })
  const start = fieldCentroid(state)
  const end = 1
  run(state, dt, end)
  const shift = fieldCentroid(state) - start
  console.log("packet", { start, shift, expect: end })
  assert.ok(Math.abs(shift - end) < 0.05, `shift ${shift}`)
})

test("uniform current exchanges kinetic and electric energy at the plasma frequency", () => {
  const dt = 0.02
  const v0 = 0.05
  const ng = 32
  const state = createEmpic("beam", { ng, ppc: 4, dt, v0, L: Math.PI * 2 })
  const omega = yeeFrequency(0, state.dx, dt, 1)
  let worstWork = 0
  let worstGauss = 0
  let worstCont = 0
  let worstEnergy = 0
  let worstEx = 0
  const quarter = Math.PI / 2 / omega
  const steps = Math.round(20 / dt)
  for (let n = 0; n < steps; n++) {
    stepEmpic(state, dt)
    worstWork = Math.max(worstWork, workGap(state))
    worstGauss = Math.max(worstGauss, state.gauss)
    worstCont = Math.max(worstCont, state.continuity)
    worstEnergy = Math.max(worstEnergy, energyError(state))
    const expected = v0 * Math.sin(omega * state.time)
    worstEx = Math.max(worstEx, Math.abs(meanOf(state.ex) - expected))
  }
  console.log("beam", { worstWork, worstGauss, worstCont, worstEnergy, worstEx, quarter, cfl: emCfl(state.dx, dt) })
  assert.ok(worstWork < 1e-10, `work ${worstWork}`)
  assert.ok(worstGauss < 1e-9, `gauss ${worstGauss}`)
  assert.ok(worstCont < 1e-9, `continuity ${worstCont}`)
  assert.ok(worstEx < 1e-6, `Ex ${worstEx}`)
  assert.ok(worstEnergy < 5e-3, `energy ${worstEnergy}`)
})

function oscillateFrequency(ng: number, dt: number, ppc: number, end = 30) {
  const length = Math.PI * 2
  const k = (Math.PI * 2) / length
  const state = createEmpic("plasma", { ng, ppc, dt, L: length, amplitude: 1e-4, k })
  const samples: { t: number; s: number }[] = []
  const steps = Math.round(end / dt)
  let worstGauss = state.gauss
  let worstCont = 0
  for (let n = 0; n < steps; n++) {
    samples.push({ t: state.time, s: modeCoeff(state.ey, k, state.dx, false) })
    stepEmpic(state, dt)
    worstGauss = Math.max(worstGauss, state.gauss)
    worstCont = Math.max(worstCont, state.continuity)
  }
  return { omega: frequencyFrom(samples), worstGauss, worstCont, state }
}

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
  for (let i = 1; i < crossings.length; i++) sum += crossings[i] - crossings[i - 1]
  return Math.PI / (sum / (crossings.length - 1))
}

test("cold transverse plasma tracks the discrete dispersion and converges to the continuum", () => {
  const length = Math.PI * 2
  const k = (Math.PI * 2) / length
  const timeRows = [0.04, 0.02, 0.01].map((dt) => {
    const row = oscillateFrequency(64, dt, 4, 24)
    return {
      dt,
      omega: row.omega,
      yee: yeeFrequency(k, length / 64, dt, 1),
      gap: Math.abs(row.omega - coldDispersion(k)),
      gauss: row.worstGauss,
      cont: row.worstCont,
    }
  })
  const gridRows = [16, 32, 64, 128].map((ng) => {
    const dt = 0.01
    const row = oscillateFrequency(ng, dt, 4, 24)
    return { ng, omega: row.omega, yee: yeeFrequency(k, length / ng, dt, 1), gap: Math.abs(row.omega - coldDispersion(k)) }
  })
  const order = Math.log(gridRows[1].gap / gridRows[2].gap) / Math.log(2)
  console.log("plasma-time", timeRows)
  console.log("plasma-grid", gridRows, "order", order)
  for (const row of timeRows) {
    assert.ok(Math.abs(row.omega - row.yee) < 0.02, `yee gap ${row.omega} ${row.yee}`)
    assert.ok(row.gauss < 1e-8)
    assert.ok(row.cont < 1e-8)
  }
  assert.ok(gridRows[3].gap < gridRows[0].gap * 0.2)
  assert.ok(order > 1.2)
})

test("quiet loading does not depend on particle number; random loading falls as 1/sqrt(N)", () => {
  const few = oscillateFrequency(32, 0.02, 4, 20)
  const many = oscillateFrequency(32, 0.02, 16, 20)
  const noiseAt = (ppc: number, seed: number) => {
    const state = createEmpic("noise", { ng: 32, ppc, dt: 0.02, seed, L: Math.PI * 2 })
    let sum = 0
    for (let j = 0; j < state.rho.length; j++) sum += state.rho[j] * state.rho[j]
    return Math.sqrt(sum / state.rho.length)
  }
  const coarse = [1, 2, 3, 4].map((seed) => noiseAt(4, seed))
  const fine = [1, 2, 3, 4].map((seed) => noiseAt(16, seed))
  const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length
  const ratio = mean(coarse) / mean(fine)
  console.log("ppc", {
    freq: [few.omega, many.omega],
    ratio,
    coarse: mean(coarse),
    fine: mean(fine),
  })
  assert.ok(Math.abs(few.omega - many.omega) < 2e-3)
  assert.ok(ratio > 1.6 && ratio < 2.4, `ratio ${ratio}`)
})

test("a longitudinal displacement keeps Gauss and continuity while energy moves", () => {
  const dt = 0.025
  const state = createEmpic("longitudinal", { ng: 64, ppc: 8, dt, amplitude: 0.01, L: Math.PI * 2 })
  let worstGauss = state.gauss
  let worstCont = 0
  let worstWork = 0
  let fieldPeak = state.field
  let kineticPeak = 0
  for (let n = 0; n < Math.round(12 / dt); n++) {
    stepEmpic(state, dt)
    worstGauss = Math.max(worstGauss, state.gauss)
    worstCont = Math.max(worstCont, state.continuity)
    worstWork = Math.max(worstWork, workGap(state))
    fieldPeak = Math.max(fieldPeak, state.field)
    kineticPeak = Math.max(kineticPeak, state.kinetic)
  }
  console.log("longitudinal", {
    worstGauss,
    worstCont,
    worstWork,
    fieldPeak,
    kineticPeak,
    energy: energyError(state),
  })
  assert.ok(worstGauss < 1e-8, `gauss ${worstGauss}`)
  assert.ok(worstCont < 1e-8, `continuity ${worstCont}`)
  assert.ok(worstWork < 1e-9, `work ${worstWork}`)
  assert.ok(kineticPeak > fieldPeak * 0.2, "particles should take a visible share of the energy")
  assert.ok(energyError(state) < 0.05)
})

function profileError(omega: number, dx: number, dt: number) {
  const amp = 1e-4
  const state = createEmpic("cutoff", { omega, amplitude: amp, L: 4, dx, dt, ppc: 8, prepared: true })
  const period = (Math.PI * 2) / omega
  run(state, dt, period)
  let worst = 0
  const scale = Math.max(amp, 1e-12)
  for (let j = 0; j < state.nx; j++) {
    const expected = amp * cutoffShape(j * state.dx, state.L, omega) * Math.cos(omega * state.time)
    worst = Math.max(worst, Math.abs(state.ey[j] - expected) / scale)
  }
  return { worst, state }
}

test("cutoff holds a decaying profile and a propagating profile", () => {
  const below = [0.1, 0.05, 0.025].map((dx) => ({ dx, ...profileError(0.5, dx, Math.min(0.02, dx * 0.4)) }))
  const above = profileError(2, 0.025, 0.01)
  console.log(
    "cutoff",
    below.map((row) => [row.dx, row.worst, row.state.gauss, row.state.continuity]),
    "above",
    above.worst,
  )
  assert.ok(below[2].worst < below[0].worst)
  assert.ok(below[2].worst < 0.05, `below ${below[2].worst}`)
  assert.ok(above.worst < 0.08, `above ${above.worst}`)
  assert.ok(below[1].state.continuity < 1e-6)
})

test("a driven wall is evanescent below cutoff and propagating above it", () => {
  const amp = 0.002
  const probe = (omega: number) => {
    const dt = 0.02
    const state = createEmpic("cutoff", {
      omega,
      amplitude: amp,
      L: 12,
      dx: 0.05,
      dt,
      ppc: 4,
      prepared: false,
    })
    run(state, dt, 5)
    const peak = new Float64Array(state.nx)
    const period = (Math.PI * 2) / omega
    const steps = Math.round(period / dt)
    for (let n = 0; n < steps; n++) {
      stepEmpic(state, dt)
      for (let j = 0; j < state.nx; j++) peak[j] = Math.max(peak[j], Math.abs(state.ey[j]))
    }
    const at = (x: number) => peak[Math.round(x / state.dx)]
    return { x1: at(1), x2: at(2) }
  }
  const low = probe(0.5)
  const high = probe(2)
  const steady = amp * Math.abs(cutoffShape(1, 12, 0.5))
  console.log("drive", { low, high, steady })
  assert.ok(Math.abs(low.x1 - steady) / amp < 0.08, `skin ${low.x1} vs ${steady}`)
  assert.ok(low.x1 < amp * 0.6)
  assert.ok(high.x2 > amp * 0.5, `propagating ${high.x2}`)
  assert.ok(high.x2 > low.x2 * 2)
})

test("Poynting flux of a periodic vacuum wave accounts for the field energy", () => {
  const length = Math.PI * 2
  const k = (Math.PI * 2) / length
  const amp = 0.03
  const dt = 0.015
  const state = createEmpic("vacuum", { ng: 96, dt, L: length, amplitude: amp, k })
  const energyDensity = state.field / state.L
  const expected = 0.5 * amp * amp
  console.log("poynting", {
    s: state.poynting,
    energyDensity,
    expected,
    field: state.field,
  })
  run(state, dt, 0.6)
  const later = state.field / state.L
  console.log("poynting-later", { s: state.poynting, later, drift: Math.abs(later - energyDensity) / expected })
  assert.ok(Math.abs(state.poynting - expected) < 0.05 * expected)
  assert.ok(Math.abs(energyDensity - expected) < 0.05 * expected)
  assert.ok(Math.abs(later - energyDensity) / expected < 0.02)
})
