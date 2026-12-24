/** 2D3V electromagnetic particle-in-cell. Not the 1D3V module and not the electrostatic PIC.
 *
 *  Two spatial coordinates and three velocity components. The stagger is the
 *  x–y reduction of the Yee cube. A third index, with the same half-cell shifts
 *  along z, is the extension. This file does not allocate that index. Two
 *  dimensions do not resolve a general magnetic topology.
 *
 *  Normalization, the same as the 1D electromagnetic module:
 *    e = m_e = ε0 = n0 = c = 1, so μ0 = 1 and ω_p = 1.
 *    Electron q/m = −1. Macroparticle mass = (Lx Ly) / N, charge = −mass.
 *    Fixed ions, n_i = 1. Time is ω_p⁻¹.
 *
 *  Maxwell:
 *    ∂Bx/∂t = −∂Ez/∂y
 *    ∂By/∂t =  ∂Ez/∂x
 *    ∂Bz/∂t =  ∂Ex/∂y − ∂Ey/∂x
 *    ∂Ex/∂t =  ∂Bz/∂y − Jx
 *    ∂Ey/∂t = −∂Bz/∂x − Jy
 *    ∂Ez/∂t =  ∂By/∂x − ∂Bx/∂y − Jz
 *    ∂Ex/∂x + ∂Ey/∂y = ρ
 *  Locations: Ex, By at (i+½, j); Ey, Bx at (i, j+½); Ez, ρ, Jz at (i, j);
 *  Bz at (i+½, j+½). Jx sits with Ex, Jy with Ey.
 *  Faraday is split around Boris so the push sees B at the integer time.
 *  Jx and Jy are Esirkepov’s charge-conserving deposit for the linear cloud.
 *  Jz is the same cloud at the midpoint, with vz at the half-step.
 *
 *  Vacuum dispersion: Ω² = κx² + κy²,
 *    κx = sin(kx Δx/2) / (Δx/2), and the same in y,
 *    then ω = (2/Δt) arcsin(Ω Δt/2).
 *  CFL: c Δt sqrt(1/Δx² + 1/Δy²) ≤ 1.
 *
 *  Cold symmetric filamentation, beams vz = ±v0, wave vector along x:
 *    ω⁴ − (ω_p² + c² k²) ω² − ω_p² k² v0² = 0.
 *  The unstable root is purely growing. The small-v0 limit is
 *    γ = |k| v0 / sqrt(ω_p² + c² k²).
 *  This is nonrelativistic. v0 is kept well below c. It is not a 3D Weibel mode
 *  and it is not a relativistic filament.
 *
 *  Sources: Yee, IEEE Trans. Antennas Propag. 14, 302 (1966);
 *  Boris, Proc. 4th Conf. Num. Sim. Plasmas (1970);
 *  Esirkepov, Comput. Phys. Commun. 135, 144 (2001);
 *  Birdsall and Langdon, Plasma Physics via Computer Simulation (1991), ch. 15;
 *  cold-beam filamentation in the nonrelativistic symmetric limit, consistent with
 *  Akhiezer et al., Plasma Electrodynamics (1975), and the cold-fluid reduction
 *  discussed by Bret, Gremillet, and Dieckmann, Phys. Plasmas 17, 120501 (2010).
 */

import { boris, electricWork } from "./plane-wave.ts"
import { mulberry32 } from "./pic.ts"

export const EM2_C = 1
export const EM2_WP = 1
export const EM2_L = Math.PI * 2
export const EM2_DT = 0.04

export type Em2Kind = "vacuum" | "oblique" | "plasma" | "gyro" | "langmuir" | "filament" | "noise" | "divb"

export type Em2State = {
  kind: Em2Kind
  deposit: boolean
  x: Float64Array
  y: Float64Array
  vx: Float64Array
  vy: Float64Array
  vz: Float64Array
  nx: number
  ny: number
  Lx: number
  Ly: number
  dx: number
  dy: number
  dt: number
  qm: number
  mass: number
  rho: Float64Array
  ex: Float64Array
  ey: Float64Array
  ez: Float64Array
  bx: Float64Array
  by: Float64Array
  bz: Float64Array
  jx: Float64Array
  jy: Float64Array
  jz: Float64Array
  time: number
  kinetic: number
  field: number
  total0: number
  halfK: number
  halfK0: number
  work: number
  gauss: number
  continuity: number
  divB: number
  steps: number
}

export function em2Cfl(dx: number, dy: number, dt: number, c = EM2_C) {
  return c * dt * Math.hypot(1 / dx, 1 / dy)
}

export function yeeKappa(k: number, d: number) {
  return Math.sin((k * d) / 2) / (d / 2)
}

/** Vacuum Yee frequency. Returns NaN when the CFL bound is crossed. */
export function yee2Frequency(kx: number, ky: number, dx: number, dy: number, dt: number) {
  const omega = Math.hypot(yeeKappa(kx, dx), yeeKappa(ky, dy))
  const arg = omega * dt * 0.5
  if (arg > 1) return Number.NaN
  return (2 / dt) * Math.asin(arg)
}

/** Growth rate of the cold symmetric filamentation root. ω_p = c = 1 unless passed. */
export function filamentGrowth(k: number, v0: number, omegaP = EM2_WP, c = EM2_C) {
  const bulk = omegaP * omegaP + c * c * k * k
  const extra = 4 * omegaP * omegaP * k * k * v0 * v0
  const gamma2 = (Math.sqrt(bulk * bulk + extra) - bulk) / 2
  return Math.sqrt(Math.max(0, gamma2))
}

/** Small-v0 limit γ = |k| v0 / sqrt(ω_p² + c² k²). */
export function filamentGrowthLimit(k: number, v0: number, omegaP = EM2_WP, c = EM2_C) {
  return (Math.abs(k) * Math.abs(v0)) / Math.sqrt(omegaP * omegaP + c * c * k * k)
}

export function mod(index: number, count: number) {
  const m = index % count
  return m < 0 ? m + count : m
}

function at(i: number, j: number, nx: number) {
  return i + nx * j
}

function blank(kind: Em2Kind, count: number, nx: number, ny: number, lx: number, ly: number, dt: number, deposit: boolean): Em2State {
  const cells = nx * ny
  return {
    kind,
    deposit,
    x: new Float64Array(count),
    y: new Float64Array(count),
    vx: new Float64Array(count),
    vy: new Float64Array(count),
    vz: new Float64Array(count),
    nx,
    ny,
    Lx: lx,
    Ly: ly,
    dx: lx / nx,
    dy: ly / ny,
    dt,
    qm: -1,
    mass: count > 0 ? (lx * ly) / count : 0,
    rho: new Float64Array(cells),
    ex: new Float64Array(cells),
    ey: new Float64Array(cells),
    ez: new Float64Array(cells),
    bx: new Float64Array(cells),
    by: new Float64Array(cells),
    bz: new Float64Array(cells),
    jx: new Float64Array(cells),
    jy: new Float64Array(cells),
    jz: new Float64Array(cells),
    time: 0,
    kinetic: 0,
    field: 0,
    total0: 0,
    halfK: 0,
    halfK0: 0,
    work: 0,
    gauss: 0,
    continuity: 0,
    divB: 0,
    steps: 0,
  }
}

function wrap(value: number, length: number) {
  const m = value % length
  return m < 0 ? m + length : m
}

function bilinear(field: Float64Array, u: number, v: number, nx: number, ny: number) {
  let i = Math.floor(u)
  let j = Math.floor(v)
  const fx = u - i
  const fy = v - j
  i = mod(i, nx)
  j = mod(j, ny)
  const i1 = i + 1 === nx ? 0 : i + 1
  const j1 = j + 1 === ny ? 0 : j + 1
  const f00 = field[at(i, j, nx)]
  const f10 = field[at(i1, j, nx)]
  const f01 = field[at(i, j1, nx)]
  const f11 = field[at(i1, j1, nx)]
  const a = f00 * (1 - fx) + f10 * fx
  const b = f01 * (1 - fx) + f11 * fx
  return a * (1 - fy) + b * fy
}

function fieldsAt(state: Em2State, x: number, y: number) {
  const { nx, ny, dx, dy } = state
  const u = x / dx
  const v = y / dy
  return {
    e: {
      x: bilinear(state.ex, u - 0.5, v, nx, ny),
      y: bilinear(state.ey, u, v - 0.5, nx, ny),
      z: bilinear(state.ez, u, v, nx, ny),
    },
    b: {
      x: bilinear(state.bx, u, v - 0.5, nx, ny),
      y: bilinear(state.by, u - 0.5, v, nx, ny),
      z: bilinear(state.bz, u - 0.5, v - 0.5, nx, ny),
    },
  }
}

function faradayInto(
  bx: Float64Array,
  by: Float64Array,
  bz: Float64Array,
  ex: Float64Array,
  ey: Float64Array,
  ez: Float64Array,
  nx: number,
  ny: number,
  dx: number,
  dy: number,
  dt: number,
) {
  for (let j = 0; j < ny; j++) {
    const j1 = j + 1 === ny ? 0 : j + 1
    for (let i = 0; i < nx; i++) {
      const i1 = i + 1 === nx ? 0 : i + 1
      const id = at(i, j, nx)
      bx[id] += -dt * ((ez[at(i, j1, nx)] - ez[id]) / dy)
      by[id] += dt * ((ez[at(i1, j, nx)] - ez[id]) / dx)
      const dExDy = (ex[at(i, j1, nx)] - ex[id]) / dy
      const dEyDx = (ey[at(i1, j, nx)] - ey[id]) / dx
      bz[id] += dt * (dExDy - dEyDx)
    }
  }
}

function faraday(state: Em2State, dt: number) {
  faradayInto(state.bx, state.by, state.bz, state.ex, state.ey, state.ez, state.nx, state.ny, state.dx, state.dy, dt)
}

function ampere(state: Em2State, dt: number) {
  const { nx, ny, dx, dy } = state
  for (let j = 0; j < ny; j++) {
    const jm = j === 0 ? ny - 1 : j - 1
    for (let i = 0; i < nx; i++) {
      const im = i === 0 ? nx - 1 : i - 1
      const id = at(i, j, nx)
      const dBzDy = (state.bz[id] - state.bz[at(i, jm, nx)]) / dy
      const dBzDx = (state.bz[id] - state.bz[at(im, j, nx)]) / dx
      const dByDx = (state.by[id] - state.by[at(im, j, nx)]) / dx
      const dBxDy = (state.bx[id] - state.bx[at(i, jm, nx)]) / dy
      state.ex[id] += dt * (dBzDy - state.jx[id])
      state.ey[id] += dt * (-dBzDx - state.jy[id])
      state.ez[id] += dt * (dByDx - dBxDy - state.jz[id])
    }
  }
}

function weight(node: number, floorIndex: number, frac: number) {
  if (node === floorIndex) return 1 - frac
  if (node === floorIndex + 1) return frac
  return 0
}

/** One straight segment that crosses at most one grid plane. Full dt, not the segment dt. */
function depositSegment(state: Em2State, x0: number, y0: number, x1: number, y1: number, charge: number, dt: number) {
  const { nx, ny, dx, dy } = state
  const u0 = x0 / dx
  const v0 = y0 / dy
  const u1 = x1 / dx
  const v1 = y1 / dy
  const i0 = Math.floor(u0)
  const j0 = Math.floor(v0)
  const i1 = Math.floor(u1)
  const j1 = Math.floor(v1)
  const fx0 = u0 - i0
  const fy0 = v0 - j0
  const fx1 = u1 - i1
  const fy1 = v1 - j1
  const baseI = Math.min(i0, i1)
  const baseJ = Math.min(j0, j1)
  const sx = Math.max(i0, i1) - baseI + 2
  const sy = Math.max(j0, j1) - baseJ + 2
  const dwx = [0, 0, 0, 0]
  const wxAvg = [0, 0, 0, 0]
  const dwy = [0, 0, 0, 0]
  const wyAvg = [0, 0, 0, 0]
  for (let a = 0; a < sx; a++) {
    const node = baseI + a
    const w0 = weight(node, i0, fx0)
    const w1 = weight(node, i1, fx1)
    dwx[a] = w1 - w0
    wxAvg[a] = 0.5 * (w0 + w1)
  }
  for (let b = 0; b < sy; b++) {
    const node = baseJ + b
    const w0 = weight(node, j0, fy0)
    const w1 = weight(node, j1, fy1)
    dwy[b] = w1 - w0
    wyAvg[b] = 0.5 * (w0 + w1)
  }
  let acc = 0
  const scaleX = -charge / (dt * dy)
  for (let a = 0; a < sx; a++) {
    acc += scaleX * dwx[a]
    if (acc === 0) continue
    const iFace = mod(baseI + a, nx)
    for (let b = 0; b < sy; b++) {
      const wy = wyAvg[b]
      if (wy === 0) continue
      state.jx[at(iFace, mod(baseJ + b, ny), nx)] += acc * wy
    }
  }
  let accY = 0
  const scaleY = -charge / (dt * dx)
  for (let b = 0; b < sy; b++) {
    accY += scaleY * dwy[b]
    if (accY === 0) continue
    const jFace = mod(baseJ + b, ny)
    for (let a = 0; a < sx; a++) {
      const wx = wxAvg[a]
      if (wx === 0) continue
      state.jy[at(mod(baseI + a, nx), jFace, nx)] += accY * wx
    }
  }
}

function depositJz(state: Em2State, x: number, y: number, charge: number, vz: number) {
  const { nx, ny, dx, dy } = state
  const u = x / dx
  const v = y / dy
  let i = Math.floor(u)
  let j = Math.floor(v)
  const fx = u - i
  const fy = v - j
  i = mod(i, nx)
  j = mod(j, ny)
  const i1 = i + 1 === nx ? 0 : i + 1
  const j1 = j + 1 === ny ? 0 : j + 1
  const scale = (charge * vz) / (dx * dy)
  state.jz[at(i, j, nx)] += scale * (1 - fx) * (1 - fy)
  state.jz[at(i1, j, nx)] += scale * fx * (1 - fy)
  state.jz[at(i, j1, nx)] += scale * (1 - fx) * fy
  state.jz[at(i1, j1, nx)] += scale * fx * fy
}

function depositPath(state: Em2State, x0: number, y0: number, x1: number, y1: number, charge: number, dt: number, vz: number) {
  const pieces = Math.max(
    1,
    Math.ceil(Math.abs(x1 - x0) / state.dx - 1e-12),
    Math.ceil(Math.abs(y1 - y0) / state.dy - 1e-12),
  )
  for (let s = 0; s < pieces; s++) {
    const a = s / pieces
    const b = (s + 1) / pieces
    depositSegment(
      state,
      x0 + (x1 - x0) * a,
      y0 + (y1 - y0) * a,
      x0 + (x1 - x0) * b,
      y0 + (y1 - y0) * b,
      charge,
      dt,
    )
  }
  depositJz(state, 0.5 * (x0 + x1), 0.5 * (y0 + y1), charge, vz)
}

function depositRho(state: Em2State) {
  state.rho.fill(0)
  const { nx, ny, dx, dy, mass } = state
  const scale = mass / (dx * dy)
  for (let p = 0; p < state.x.length; p++) {
    const u = state.x[p] / dx
    const v = state.y[p] / dy
    let i = Math.floor(u)
    let j = Math.floor(v)
    const fx = u - i
    const fy = v - j
    i = mod(i, nx)
    j = mod(j, ny)
    const i1 = i + 1 === nx ? 0 : i + 1
    const j1 = j + 1 === ny ? 0 : j + 1
    state.rho[at(i, j, nx)] += scale * (1 - fx) * (1 - fy)
    state.rho[at(i1, j, nx)] += scale * fx * (1 - fy)
    state.rho[at(i, j1, nx)] += scale * (1 - fx) * fy
    state.rho[at(i1, j1, nx)] += scale * fx * fy
  }
  for (let n = 0; n < state.rho.length; n++) state.rho[n] = 1 - state.rho[n]
}

function gaussResidual(state: Em2State) {
  let worst = 0
  const { nx, ny, dx, dy } = state
  for (let j = 0; j < ny; j++) {
    const jm = j === 0 ? ny - 1 : j - 1
    for (let i = 0; i < nx; i++) {
      const im = i === 0 ? nx - 1 : i - 1
      const id = at(i, j, nx)
      const div = (state.ex[id] - state.ex[at(im, j, nx)]) / dx + (state.ey[id] - state.ey[at(i, jm, nx)]) / dy
      worst = Math.max(worst, Math.abs(div - state.rho[id]))
    }
  }
  return worst
}

function continuityResidual(state: Em2State, before: Float64Array, dt: number) {
  let worst = 0
  const { nx, ny, dx, dy } = state
  for (let j = 0; j < ny; j++) {
    const jm = j === 0 ? ny - 1 : j - 1
    for (let i = 0; i < nx; i++) {
      const im = i === 0 ? nx - 1 : i - 1
      const id = at(i, j, nx)
      const div = (state.jx[id] - state.jx[at(im, j, nx)]) / dx + (state.jy[id] - state.jy[at(i, jm, nx)]) / dy
      worst = Math.max(worst, Math.abs((state.rho[id] - before[id]) / dt + div))
    }
  }
  return worst
}

export function divBResidual(state: Em2State) {
  let worst = 0
  const { nx, ny, dx, dy } = state
  for (let j = 0; j < ny; j++) {
    const j1 = j + 1 === ny ? 0 : j + 1
    for (let i = 0; i < nx; i++) {
      const i1 = i + 1 === nx ? 0 : i + 1
      const div = (state.bx[at(i1, j, nx)] - state.bx[at(i, j, nx)]) / dx + (state.by[at(i, j1, nx)] - state.by[at(i, j, nx)]) / dy
      worst = Math.max(worst, Math.abs(div))
    }
  }
  return worst
}

function sumSquares(values: Float64Array) {
  let sum = 0
  for (let i = 0; i < values.length; i++) sum += values[i] * values[i]
  return sum
}

export function integerFieldEnergy(state: Em2State) {
  const bx = state.bx.slice()
  const by = state.by.slice()
  const bz = state.bz.slice()
  faradayInto(bx, by, bz, state.ex, state.ey, state.ez, state.nx, state.ny, state.dx, state.dy, state.dt * 0.5)
  const area = state.dx * state.dy
  return 0.5 * area * (sumSquares(state.ex) + sumSquares(state.ey) + sumSquares(state.ez) + sumSquares(bx) + sumSquares(by) + sumSquares(bz))
}

function halfKinetic(state: Em2State) {
  let sum = 0
  for (let p = 0; p < state.x.length; p++) {
    sum += state.vx[p] * state.vx[p] + state.vy[p] * state.vy[p] + state.vz[p] * state.vz[p]
  }
  return 0.5 * state.mass * sum
}

function syncKinetic(state: Em2State) {
  const half = state.dt * 0.5
  let sum = 0
  for (let p = 0; p < state.x.length; p++) {
    const field = fieldsAt(state, state.x[p], state.y[p])
    const qm = state.qm
    const ax = qm * (field.e.x + state.vy[p] * field.b.z - state.vz[p] * field.b.y)
    const ay = qm * (field.e.y + state.vz[p] * field.b.x - state.vx[p] * field.b.z)
    const az = qm * (field.e.z + state.vx[p] * field.b.y - state.vy[p] * field.b.x)
    const vx = state.vx[p] + ax * half
    const vy = state.vy[p] + ay * half
    const vz = state.vz[p] + az * half
    sum += vx * vx + vy * vy + vz * vz
  }
  return 0.5 * state.mass * sum
}

function note(state: Em2State) {
  state.kinetic = syncKinetic(state)
  state.halfK = halfKinetic(state)
  state.field = integerFieldEnergy(state)
  state.gauss = gaussResidual(state)
  state.divB = divBResidual(state)
}

function placeLattice(state: Em2State, gx: number, gy: number) {
  let p = 0
  for (let j = 0; j < gy; j++) {
    for (let i = 0; i < gx; i++) {
      state.x[p] = ((i + 0.5) * state.Lx) / gx
      state.y[p] = ((j + 0.5) * state.Ly) / gy
      p += 1
    }
  }
  return p
}

function paintWave(state: Em2State, kx: number, ky: number, amplitude: number) {
  const kappaX = yeeKappa(kx, state.dx)
  const kappaY = yeeKappa(ky, state.dy)
  const kappa = Math.hypot(kappaX, kappaY)
  const omega = yee2Frequency(kx, ky, state.dx, state.dy, state.dt)
  const exAmp = kappa === 0 ? 0 : -(kappaY / kappa) * amplitude
  const eyAmp = kappa === 0 ? 0 : (kappaX / kappa) * amplitude
  const shift = omega * state.dt * 0.5
  const { nx, ny, dx, dy } = state
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const id = at(i, j, nx)
      state.ex[id] = exAmp * Math.cos(kx * (i + 0.5) * dx + ky * j * dy)
      state.ey[id] = eyAmp * Math.cos(kx * i * dx + ky * (j + 0.5) * dy)
      state.bz[id] = amplitude * Math.cos(kx * (i + 0.5) * dx + ky * (j + 0.5) * dy + shift)
    }
  }
}

function initPlasma(state: Em2State, kx: number, amplitude: number) {
  const pairs = state.x.length
  const gx = state.nx * 2
  const gy = pairs / gx
  placeLattice(state, gx, gy)
  const dx = state.dx
  const omega = yee2Frequency(kx, 0, dx, state.dy, state.dt)
  const kappa = yeeKappa(kx, dx)
  const big = Math.hypot(kappa, EM2_WP)
  const bAmp = (kappa / big) * amplitude
  const vAmp = -amplitude / big
  const s = Math.sin(omega * state.dt * 0.5)
  const { nx, ny } = state
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const id = at(i, j, nx)
      state.ey[id] = amplitude * Math.cos(kx * i * dx)
      state.bz[id] = -bAmp * s * Math.sin(kx * (i + 0.5) * dx)
    }
  }
  for (let p = 0; p < state.x.length; p++) state.vy[p] = vAmp * -s * Math.cos(kx * state.x[p])
}

function initLangmuir(state: Em2State, kx: number, amplitude: number) {
  const gx = state.nx
  const gy = state.x.length / gx
  placeLattice(state, gx, gy)
  for (let p = 0; p < state.x.length; p++) {
    state.x[p] = wrap(state.x[p] + amplitude * Math.sin(kx * state.x[p]), state.Lx)
  }
}

function setExFromRho(state: Em2State) {
  const { nx, ny, dx } = state
  for (let j = 0; j < ny; j++) {
    let acc = 0
    for (let i = 0; i < nx; i++) {
      acc += state.rho[at(i, j, nx)] * dx
      state.ex[at(i, j, nx)] = acc
    }
    let mean = 0
    for (let i = 0; i < nx; i++) mean += state.ex[at(i, j, nx)]
    mean /= nx
    for (let i = 0; i < nx; i++) state.ex[at(i, j, nx)] -= mean
  }
}

function rewindVelocity(state: Em2State) {
  const half = state.dt * 0.5
  for (let p = 0; p < state.x.length; p++) {
    const field = fieldsAt(state, state.x[p], state.y[p])
    const qm = state.qm
    state.vx[p] -= qm * field.e.x * half
    state.vy[p] -= qm * field.e.y * half
    state.vz[p] -= qm * field.e.z * half
  }
}

function initFilament(state: Em2State, k: number, v0: number, amplitude: number) {
  const positions = state.x.length / 2
  const gx = state.nx * 2
  const gy = positions / gx
  for (let j = 0; j < gy; j++) {
    for (let i = 0; i < gx; i++) {
      const p = 2 * (i + gx * j)
      const x = ((i + 0.5) * state.Lx) / gx
      const y = ((j + 0.5) * state.Ly) / gy
      state.x[p] = x
      state.y[p] = y
      state.x[p + 1] = x
      state.y[p + 1] = y
    }
  }
  const gamma = filamentGrowth(k, v0)
  const boost = gamma > 1e-8 ? v0 / gamma : 0
  for (let p = 0; p < state.x.length; p++) {
    const beam = p % 2 === 0 ? 1 : -1
    const x = state.x[p]
    state.vz[p] = beam * v0 - (amplitude / k) * Math.sin(k * x)
    state.vx[p] = beam * boost * amplitude * Math.cos(k * x)
  }
  const { nx, ny, dx } = state
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const id = at(i, j, nx)
      state.by[id] = amplitude * Math.cos(k * (i + 0.5) * dx)
      state.ez[id] = (gamma / k) * amplitude * Math.sin(k * i * dx)
    }
  }
}

function jitterParticles(state: Em2State, amp: number, seed: number) {
  const rand = mulberry32(seed)
  for (let p = 0; p < state.x.length; p++) {
    state.x[p] = wrap(state.x[p] + (rand() - 0.5) * amp, state.Lx)
    state.y[p] = wrap(state.y[p] + (rand() - 0.5) * amp, state.Ly)
  }
}

function initGyro(state: Em2State, speed: number, omega: number, count: number) {
  const rand = mulberry32(214)
  for (let p = 0; p < count; p++) {
    const phase = rand() * Math.PI * 2
    state.x[p] = state.Lx * (0.35 + 0.3 * rand())
    state.y[p] = state.Ly * (0.35 + 0.3 * rand())
    state.vx[p] = speed * Math.cos(phase)
    state.vy[p] = speed * Math.sin(phase)
  }
  state.bz.fill(omega)
}

function initNoise(state: Em2State, seed: number) {
  const rand = mulberry32(seed)
  for (let p = 0; p < state.x.length; p++) {
    state.x[p] = rand() * state.Lx
    state.y[p] = rand() * state.Ly
  }
}

function initDivB(state: Em2State, seed: number) {
  const rand = mulberry32(seed)
  const { nx, ny, dx, dy } = state
  const az = new Float64Array(nx * ny)
  for (let n = 0; n < az.length; n++) az[n] = (rand() - 0.5) * 0.02
  for (let j = 0; j < ny; j++) {
    const j1 = j + 1 === ny ? 0 : j + 1
    for (let i = 0; i < nx; i++) {
      const i1 = i + 1 === nx ? 0 : i + 1
      const id = at(i, j, nx)
      state.bx[id] = (az[at(i, j1, nx)] - az[id]) / dy
      state.by[id] = -(az[at(i1, j, nx)] - az[id]) / dx
    }
  }
  initNoise(state, seed + 1)
}

function finish(state: Em2State) {
  if (state.deposit && state.x.length > 0) depositRho(state)
  if (state.kind === "langmuir") {
    setExFromRho(state)
    rewindVelocity(state)
  }
  note(state)
  state.total0 = state.kinetic + state.field
  state.halfK0 = state.halfK
  state.work = 0
  state.gauss = gaussResidual(state)
  state.divB = divBResidual(state)
  return state
}

export function createEm2(
  kind: Em2Kind,
  options: {
    nx?: number
    ny?: number
    ppc?: number
    Lx?: number
    Ly?: number
    dt?: number
    amplitude?: number
    kx?: number
    ky?: number
    v0?: number
    speed?: number
    omega?: number
    count?: number
    seed?: number
    deposit?: boolean
    jitter?: number
  } = {},
) {
  const nx = options.nx ?? 32
  const ny = options.ny ?? 32
  const lx = options.Lx ?? EM2_L
  const ly = options.Ly ?? EM2_L
  const dt = options.dt ?? EM2_DT
  const deposit = options.deposit ?? kind !== "gyro"
  const ppc = options.ppc ?? (kind === "vacuum" || kind === "oblique" ? 0 : 4)
  const count = kind === "gyro" ? (options.count ?? 1) : nx * ny * ppc
  const state = blank(kind, count, nx, ny, lx, ly, dt, deposit && count > 0)
  const amp = options.amplitude ?? 1e-4
  const kx = options.kx ?? (Math.PI * 2) / lx
  const ky = options.ky ?? 0
  if (kind === "vacuum" || kind === "oblique") paintWave(state, kind === "vacuum" ? kx : kx, kind === "vacuum" ? 0 : ky, amp)
  else if (kind === "plasma") initPlasma(state, kx, amp)
  else if (kind === "langmuir") initLangmuir(state, kx, amp)
  else if (kind === "filament") {
    initFilament(state, kx, options.v0 ?? 0.15, amp)
    if (options.jitter) jitterParticles(state, options.jitter, options.seed ?? 214)
  } else if (kind === "gyro") initGyro(state, options.speed ?? 0.05, options.omega ?? 0.5, count)
  else if (kind === "noise") initNoise(state, options.seed ?? 214)
  else if (kind === "divb") initDivB(state, options.seed ?? 214)
  return finish(state)
}

export function stepEm2(state: Em2State, dt = state.dt) {
  const before = state.rho.slice()
  state.jx.fill(0)
  state.jy.fill(0)
  state.jz.fill(0)
  faraday(state, dt * 0.5)
  const charge = -state.mass
  if (state.deposit) {
    for (let p = 0; p < state.x.length; p++) {
      const x0 = state.x[p]
      const y0 = state.y[p]
      const field = fieldsAt(state, x0, y0)
      const beforeP = { x: x0, y: y0, z: 0, vx: state.vx[p], vy: state.vy[p], vz: state.vz[p], q: -1, m: 1 }
      const after = boris(beforeP, field.e, field.b, dt)
      state.work += state.mass * electricWork(beforeP, after, field.e, dt)
      const x1 = x0 + after.vx * dt
      const y1 = y0 + after.vy * dt
      depositPath(state, x0, y0, x1, y1, charge, dt, after.vz)
      state.x[p] = wrap(x1, state.Lx)
      state.y[p] = wrap(y1, state.Ly)
      state.vx[p] = after.vx
      state.vy[p] = after.vy
      state.vz[p] = after.vz
    }
  } else {
    for (let p = 0; p < state.x.length; p++) {
      const field = fieldsAt(state, state.x[p], state.y[p])
      const beforeP = {
        x: state.x[p],
        y: state.y[p],
        z: 0,
        vx: state.vx[p],
        vy: state.vy[p],
        vz: state.vz[p],
        q: -1,
        m: 1,
      }
      const after = boris(beforeP, field.e, field.b, dt)
      state.work += state.mass * electricWork(beforeP, after, field.e, dt)
      state.x[p] = wrap(state.x[p] + after.vx * dt, state.Lx)
      state.y[p] = wrap(state.y[p] + after.vy * dt, state.Ly)
      state.vx[p] = after.vx
      state.vy[p] = after.vy
      state.vz[p] = after.vz
    }
  }
  faraday(state, dt * 0.5)
  ampere(state, dt)
  state.time += dt
  state.steps += 1
  if (state.deposit && state.x.length > 0) {
    depositRho(state)
    state.continuity = continuityResidual(state, before, dt)
  } else {
    state.continuity = 0
  }
  note(state)
}

export function energyError(state: Em2State) {
  const scale = Math.max(Math.abs(state.total0), 1e-16)
  return Math.abs(state.kinetic + state.field - state.total0) / scale
}

export function workGap(state: Em2State) {
  return Math.abs(state.halfK - state.halfK0 - state.work)
}

/** Amplitude of cos(kx x + ky y) on a staggered lattice. stag is 0 or 0.5. */
export function modeAmplitude(
  values: Float64Array,
  nx: number,
  ny: number,
  kx: number,
  ky: number,
  dx: number,
  dy: number,
  stagX: number,
  stagY: number,
) {
  let cosine = 0
  let sine = 0
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const phase = kx * (i + stagX) * dx + ky * (j + stagY) * dy
      const value = values[at(i, j, nx)]
      cosine += value * Math.cos(phase)
      sine += value * Math.sin(phase)
    }
  }
  const norm = 2 / (nx * ny)
  return Math.hypot(cosine * norm, sine * norm)
}

export function modePhase(
  values: Float64Array,
  nx: number,
  ny: number,
  kx: number,
  ky: number,
  dx: number,
  dy: number,
  stagX: number,
  stagY: number,
) {
  let cosine = 0
  let sine = 0
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const phase = kx * (i + stagX) * dx + ky * (j + stagY) * dy
      const value = values[at(i, j, nx)]
      cosine += value * Math.cos(phase)
      sine += value * Math.sin(phase)
    }
  }
  return Math.atan2(sine, cosine)
}

export function rms(values: Float64Array) {
  return Math.sqrt(sumSquares(values) / values.length)
}

export function fitGrowth(times: number[], amplitudes: number[]) {
  let n = 0
  let st = 0
  let sy = 0
  let stt = 0
  let sty = 0
  for (let i = 0; i < times.length; i++) {
    if (!(amplitudes[i] > 0)) continue
    const y = Math.log(amplitudes[i])
    const t = times[i]
    n += 1
    st += t
    sy += y
    stt += t * t
    sty += t * y
  }
  const den = n * stt - st * st
  if (n < 3 || den === 0) return Number.NaN
  return (n * sty - st * sy) / den
}
