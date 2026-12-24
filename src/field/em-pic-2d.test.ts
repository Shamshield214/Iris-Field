import assert from "node:assert/strict"
import { test } from "node:test"
import {
  createEm2,
  em2Cfl,
  energyError,
  filamentGrowth,
  filamentGrowthLimit,
  fitGrowth,
  modePhase,
  rms,
  stepEm2,
  workGap,
  yee2Frequency,
  type Em2State,
} from "./em-pic-2d.ts"
import { shapeFrequency, yeeFrequency } from "./em-pic.ts"

function run(state: Em2State, end: number) {
  const steps = Math.round(end / state.dt)
  for (let n = 0; n < steps; n++) stepEm2(state)
  return state
}

function wrapPhase(delta: number) {
  const turn = Math.PI * 2
  return delta - turn * Math.round(delta / turn)
}

test("the 2D CFL bound and the cold filamentation root are the stated formulas", () => {
  const dx = (Math.PI * 2) / 32
  assert.ok(em2Cfl(dx, dx, 0.04) < 1)
  assert.ok(em2Cfl(dx, dx, dx) > 1)
  const nyquist = Math.PI / dx
  assert.ok(Number.isNaN(yee2Frequency(nyquist, nyquist, dx, dx, dx * 0.8)))
  assert.ok(Number.isFinite(yee2Frequency(nyquist, 0, dx, dx, dx * 0.4)))
  const k = 1
  const v0 = 0.05
  const full = filamentGrowth(k, v0)
  const limit = filamentGrowthLimit(k, v0)
  assert.ok(Math.abs(full - limit) / limit < 0.02, `small-v ${full} ${limit}`)
  assert.ok(filamentGrowth(k, 0) === 0)
  const big = filamentGrowth(1, 0.2)
  assert.ok(big > filamentGrowthLimit(1, 0.2) * 0.5)
  console.log("filament-root", { full, limit, v02: big, limit02: filamentGrowthLimit(1, 0.2) })
})

test("one step of a moving plasma keeps charge continuity", () => {
  const state = createEm2("noise", { nx: 12, ny: 8, ppc: 4, dt: 0.05, seed: 9 })
  for (let p = 0; p < state.x.length; p++) {
    state.vx[p] = 0.35
    state.vy[p] = -0.22
    state.vz[p] = 0.1
  }
  stepEm2(state)
  console.log("continuity", { continuity: state.continuity, gauss: state.gauss, divB: state.divB })
  assert.ok(state.continuity < 1e-9, `continuity ${state.continuity}`)
})

test("a divergence-free magnetic field stays divergence-free", () => {
  const state = createEm2("divb", { nx: 16, ny: 12, ppc: 4, dt: 0.04, seed: 11 })
  const initial = state.divB
  let worst = initial
  for (let n = 0; n < 40; n++) {
    stepEm2(state)
    worst = Math.max(worst, state.divB)
  }
  console.log("divb", { initial, worst, gauss: state.gauss })
  assert.ok(initial < 1e-12, `initial ${initial}`)
  assert.ok(worst < 1e-9, `later ${worst}`)
})

test("vacuum waves propagate on the Yee phase along x, along y, and obliquely", () => {
  const check = (kx: number, ky: number, label: string) => {
    const dt = 0.02
    const nx = 32
    const ny = 32
    const state = createEm2(kx === 0 || ky === 0 ? "oblique" : "oblique", {
      nx,
      ny,
      dt,
      amplitude: 0.02,
      kx,
      ky,
    })
    const omega = yee2Frequency(kx, ky, state.dx, state.dy, dt)
    const useEx = Math.abs(kx) < Math.abs(ky)
    const field = useEx ? state.ex : state.ey
    const stagX = useEx ? 0.5 : 0
    const stagY = useEx ? 0 : 0.5
    const phase0 = modePhase(field, nx, ny, kx, ky, state.dx, state.dy, stagX, stagY)
    const period = (Math.PI * 2) / omega
    const steps = Math.round(period / dt)
    for (let n = 0; n < steps; n++) stepEm2(state)
    const phase = modePhase(useEx ? state.ex : state.ey, nx, ny, kx, ky, state.dx, state.dy, stagX, stagY)
    const gap = Math.abs(wrapPhase(phase - phase0 - omega * state.time))
    console.log("vacuum-2d", { label, omega, gap, cfl: em2Cfl(state.dx, state.dy, dt), gauss: state.gauss, divB: state.divB })
    assert.ok(gap < 1e-6, `${label} phase ${gap}`)
    assert.ok(state.gauss < 1e-8, `${label} gauss ${state.gauss}`)
    assert.ok(state.divB < 1e-10, `${label} divB ${state.divB}`)
  }
  check(1, 0, "axial-x")
  check(0, 1, "axial-y")
  check(1, 1, "oblique")
})

test("numerical anisotropy follows the Yee root, not the continuum speed", () => {
  const dt = 0.02
  const nx = 48
  const measure = (kx: number, ky: number) => {
    const state = createEm2("oblique", { nx, ny: nx, dt, amplitude: 0.01, kx, ky })
    const omega = yee2Frequency(kx, ky, state.dx, state.dy, dt)
    const continuum = Math.hypot(kx, ky)
    const useEx = Math.abs(kx) < Math.abs(ky)
    const stagX = useEx ? 0.5 : 0
    const stagY = useEx ? 0 : 0.5
    const phase0 = modePhase(useEx ? state.ex : state.ey, nx, nx, kx, ky, state.dx, state.dy, stagX, stagY)
    run(state, 0.4)
    const phase = modePhase(useEx ? state.ex : state.ey, nx, nx, kx, ky, state.dx, state.dy, stagX, stagY)
    const yeeGap = Math.abs(wrapPhase(phase - phase0 - omega * state.time))
    const continuumGap = Math.abs(wrapPhase(phase - phase0 - continuum * state.time))
    return { omega, continuum, yeeGap, continuumGap }
  }
  const axial = measure(10, 0)
  const oblique = measure(6, 8)
  console.log("anisotropy", { axial, oblique })
  assert.ok(axial.yeeGap < 1e-4, `axial yee ${axial.yeeGap}`)
  assert.ok(oblique.yeeGap < 1e-4, `oblique yee ${oblique.yeeGap}`)
  assert.ok(axial.continuumGap > 0.05)
  assert.ok(oblique.continuumGap > 0.05)
  assert.ok(Math.abs(axial.continuumGap - oblique.continuumGap) > 0.02)
})

test("vacuum phase error against c|k| falls as the grid is refined", () => {
  const errors: number[] = []
  for (const n of [16, 32, 64]) {
    const dt = ((Math.PI * 2) / n) * 0.25
    const state = createEm2("vacuum", { nx: n, ny: n, dt, amplitude: 0.01, kx: 1 })
    const phase0 = modePhase(state.ey, n, n, 1, 0, state.dx, state.dy, 0, 0.5)
    run(state, 0.8)
    const phase = modePhase(state.ey, n, n, 1, 0, state.dx, state.dy, 0, 0.5)
    errors.push(Math.abs(wrapPhase(phase - phase0 - state.time)))
  }
  const order = Math.log(errors[0] / errors[1]) / Math.log(2)
  console.log("vacuum-order", errors, order)
  assert.ok(errors[2] < errors[0] * 0.1)
  assert.ok(order > 1.5, `order ${order}`)
})

test("a cold transverse wave in the 2D grid sits on the 1D CIC root", () => {
  const dt = 0.02
  const nx = 32
  const ny = 4
  const k = 1
  const state = createEm2("plasma", { nx, ny, ppc: 4, dt, amplitude: 1e-4, kx: k })
  const samples: { t: number; s: number }[] = []
  let worstG = state.gauss
  let worstC = 0
  const steps = Math.round(20 / dt)
  for (let n = 0; n < steps; n++) {
    let cosine = 0
    for (let i = 0; i < nx; i++) cosine += state.ey[i] * Math.cos(k * i * state.dx)
    samples.push({ t: state.time, s: cosine })
    stepEm2(state)
    worstG = Math.max(worstG, state.gauss)
    worstC = Math.max(worstC, state.continuity)
  }
  const crossings: number[] = []
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1]
    const b = samples[i]
    if (a.s === 0 || a.s * b.s < 0) {
      const frac = a.s / (a.s - b.s)
      crossings.push(a.t + frac * (b.t - a.t))
    }
  }
  assert.ok(crossings.length >= 4)
  let sum = 0
  for (let i = 1; i < crossings.length; i++) sum += crossings[i] - crossings[i - 1]
  const omega = Math.PI / (sum / (crossings.length - 1))
  const shaped = shapeFrequency(k, state.dx, dt, 1)
  const fluid = yeeFrequency(k, state.dx, dt, 1)
  console.log("plasma-2d", { omega, shaped, fluid, gauss: worstG, continuity: worstC })
  assert.ok(Math.abs(omega - shaped) < Math.abs(omega - fluid), `shape should win ${omega} ${shaped} ${fluid}`)
  assert.ok(Math.abs(omega - shaped) < 2e-3, `gap ${omega - shaped}`)
  assert.ok(worstG < 1e-8, `gauss ${worstG}`)
  assert.ok(worstC < 1e-8, `continuity ${worstC}`)
})

test("uniform B rotates a test electron at the cyclotron frequency", () => {
  const omega = 0.8
  const speed = 0.04
  const errors: number[] = []
  for (const dt of [0.05, 0.025, 0.0125]) {
    const state = createEm2("gyro", { nx: 8, ny: 8, dt, count: 1, speed, omega, deposit: false })
    state.vx[0] = speed
    state.vy[0] = 0
    state.vz[0] = 0
    const turns = 1
    const end = (Math.PI * 2 * turns) / omega
    run(state, end)
    const angle = Math.atan2(state.vy[0], state.vx[0])
    errors.push(Math.abs(wrapPhase(angle - omega * state.time)))
  }
  const order = Math.log(errors[0] / errors[1]) / Math.log(2)
  console.log("gyro", { errors, order })
  assert.ok(errors[2] < errors[0] * 0.3)
  assert.ok(order > 1.5, `order ${order}`)
})

test("a longitudinal oscillation exchanges particle and field energy", () => {
  const state = createEm2("langmuir", { nx: 32, ny: 4, ppc: 4, dt: 0.025, amplitude: 0.01, kx: 1 })
  let worstG = state.gauss
  let worstC = 0
  let worstW = 0
  let fieldPeak = state.field
  let kineticPeak = 0
  for (let n = 0; n < Math.round(12 / state.dt); n++) {
    stepEm2(state)
    worstG = Math.max(worstG, state.gauss)
    worstC = Math.max(worstC, state.continuity)
    worstW = Math.max(worstW, workGap(state))
    fieldPeak = Math.max(fieldPeak, state.field)
    kineticPeak = Math.max(kineticPeak, state.kinetic)
  }
  console.log("langmuir", { worstG, worstC, worstW, fieldPeak, kineticPeak, energy: energyError(state), divB: state.divB })
  assert.ok(worstG < 1e-8, `gauss ${worstG}`)
  assert.ok(worstC < 1e-8, `continuity ${worstC}`)
  assert.ok(worstW < 1e-8, `work ${worstW}`)
  assert.ok(state.divB < 1e-8, `divB ${state.divB}`)
  assert.ok(kineticPeak > 0, "particles should move")
  assert.ok(fieldPeak > 0, "the field should hold energy")
  assert.ok(energyError(state) < 0.05, `energy ${energyError(state)}`)
})

test("random loading noise falls when the particle number rises", () => {
  const noise = (ppc: number) => {
    const values = [1, 2, 3, 4].map((seed) => rms(createEm2("noise", { nx: 16, ny: 16, ppc, seed }).rho))
    return values.reduce((a, b) => a + b, 0) / values.length
  }
  const coarse = noise(4)
  const fine = noise(16)
  const ratio = coarse / fine
  console.log("ppc-2d", { coarse, fine, ratio })
  assert.ok(ratio > 1.6 && ratio < 2.4, `ratio ${ratio}`)
})

function filamentRun(nx: number, v0: number, amplitude: number, dt = 0.04, end = 48, jitter = 0) {
  const ny = 4
  const ppc = 4
  const state = createEm2("filament", {
    nx,
    ny,
    ppc,
    dt,
    amplitude,
    kx: 1,
    v0,
    jitter,
    seed: 5,
  })
  const times: number[] = []
  const amps: number[] = []
  let worstG = state.gauss
  let worstC = 0
  let worstD = state.divB
  let peak = 0
  const started = performance.now()
  const steps = Math.round(end / dt)
  for (let n = 0; n < steps; n++) {
    let cosine = 0
    for (let j = 0; j < state.ny; j++) {
      for (let i = 0; i < state.nx; i++) {
        cosine += state.by[i + state.nx * j] * Math.cos((i + 0.5) * state.dx)
      }
    }
    const signed = (2 * cosine) / (state.nx * state.ny)
    peak = Math.max(peak, Math.abs(signed))
    if (state.time >= 32 && state.time <= 46) {
      times.push(state.time)
      amps.push(Math.abs(signed))
    }
    stepEm2(state)
    worstG = Math.max(worstG, state.gauss)
    worstC = Math.max(worstC, state.continuity)
    worstD = Math.max(worstD, state.divB)
  }
  const elapsed = (performance.now() - started) / 1000
  return {
    gamma: fitGrowth(times, amps),
    final: Math.abs(signedBy(state)),
    peak,
    gauss: worstG,
    continuity: worstC,
    divB: worstD,
    particles: state.x.length,
    steps,
    elapsed,
    rate: (state.x.length * steps) / elapsed,
    initial: amplitude,
  }
}

function signedBy(state: Em2State) {
  let cosine = 0
  for (let j = 0; j < state.ny; j++) {
    for (let i = 0; i < state.nx; i++) cosine += state.by[i + state.nx * j] * Math.cos((i + 0.5) * state.dx)
  }
  return (2 * cosine) / (state.nx * state.ny)
}

test("filamentation grows at the cold-beam rate, and a quiet beam does not", () => {
  const expected = filamentGrowth(1, 0.15)
  const coarse = filamentRun(16, 0.15, 1e-5)
  const mid = filamentRun(32, 0.15, 1e-5)
  const fine = filamentRun(48, 0.15, 1e-5)
  const otherSeed = filamentRun(32, 0.15, 1e-4)
  const quiet = filamentRun(32, 0, 1e-5)
  const noisy = filamentRun(32, 0.15, 0, 0.04, 48, 0.001)
  console.log("filament", { expected, coarse, mid, fine, otherSeed, quiet, noisy })
  for (const row of [coarse, mid, fine, otherSeed]) {
    assert.ok(row.continuity < 1e-8, `continuity ${row.continuity}`)
    assert.ok(row.gauss < 1e-6, `gauss ${row.gauss}`)
    assert.ok(row.divB < 1e-8, `divB ${row.divB}`)
    assert.ok(Math.abs(row.gamma - expected) / expected < 0.02, `gamma ${row.gamma}`)
  }
  assert.ok(Math.abs(mid.gamma - otherSeed.gamma) < 0.005, `seed ${mid.gamma} ${otherSeed.gamma}`)
  assert.ok(quiet.peak < quiet.initial * 2, `quiet grew ${quiet.peak}`)
  assert.ok(mid.final > mid.initial * 20, `seeded final ${mid.final}`)
  assert.ok(noisy.continuity < 1e-8, `noise continuity ${noisy.continuity}`)
  assert.ok(noisy.divB < 1e-8, `noise divB ${noisy.divB}`)
  assert.ok(noisy.final < mid.final, `noise floor ${noisy.final} vs seeded ${mid.final}`)
})
