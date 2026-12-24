/** 1D3V electromagnetic particle-in-cell. Not the electrostatic PIC module.
 *
 *  One spatial coordinate, three velocity components. Variation is only along x,
 *  so ∇·B = ∂Bx/∂x and Bx is a uniform constant, kept at 0. This grid cannot
 *  represent reconnection, turbulence, jets, or a spiral.
 *
 *  Normalization, the same electron units as the electrostatic module, plus c:
 *    e = m_e = ε0 = n0 = c = 1, so μ0 = 1 and ω_p = 1.
 *    Electron q/m = −1. Macroparticle mass = L/N, charge = −mass.
 *    Skin depth c/ω_p = 1. Time is ω_p⁻¹.
 *
 *  Maxwell, 1D:
 *    ∂Ex/∂x = ρ,          ∂Ex/∂t = −Jx
 *    ∂Bz/∂t = −∂Ey/∂x,    ∂Ey/∂t = −∂Bz/∂x − Jy
 *    ∂By/∂t =  ∂Ez/∂x,    ∂Ez/∂t =  ∂By/∂x − Jz
 *  Lorentz: m a = q (E + v × B). Magnetic rotation does no work.
 *
 *  Yee staggering. E and ρ and x at integer time. B, J, and v at the half-step.
 *  Nodes hold Ey, Ez, Jy, Jz, ρ. Faces, halfway between nodes, hold Ex, Jx, By, Bz.
 *  Faraday is split in half around the particle push so Boris sees B at integer time.
 *  Longitudinal current is Esirkepov’s charge-conserving deposit (1D CIC).
 *  Transverse current uses the same cloud at the midpoint, with v at the half-step.
 *
 *  Vacuum dispersion of this grid: Ω = κ, with
 *    κ = sin(k Δx/2) / (Δx/2),   Ω = sin(ω Δt/2) / (Δt/2).
 *  Cold transverse fluid on the same grid, before the particle shape:
 *    Ω² = ω_p² + κ², so ω² → ω_p² + c² k² as Δx, Δt → 0.
 *  Linear CIC gather and deposit each contribute S(k) = [sin(ξ)/ξ]², ξ = k Δx/2.
 *  The principal-zone cold root is therefore Ω² = κ² + ω_p² S(k)².
 *  The first alias is smaller by about [ξ / (ξ+π)]⁴ and is not in that root.
 *
 *  Staggered energy. v and B and J sit at the half-step. E, x, and ρ sit at the integer step.
 *  Half-step kinetic energy changes by the electric work; the magnetic rotation does none.
 *  Integer-time kinetic energy is that half-step velocity pushed by Δt/2 with the integer-time field.
 *  Integer-time field energy advances a copy of B by Δt/2. Their sum is a diagnostic, not an invariant.
 *  On the driven wall the boundary replaces Ey after the update. The ledger is
 *    Δ(K + W) = ∫ (S_in − S_out) dt + residual,
 *  with S_x = Ey Bz − Ez By sampled when E and B are both at the integer time.
 *  S_out is the flux at the shorted end. A shorted end has Ey = 0, so that flux is zero
 *  only while the stored face field says so; the account uses the stored values.
 *
 *  CFL: a production step requires c Δt/Δx ≤ 0.95. The limit 1 is the Nyquist boundary and is not used. Plasma: ω_p Δt < 2.
 *
 *  Sources: Yee, IEEE Trans. Antennas Propag. 14, 302 (1966);
 *  Boris, Proc. 4th Conf. Num. Sim. Plasmas (1970);
 *  Esirkepov, Comput. Phys. Commun. 135, 144 (2001);
 *  Birdsall and Langdon, Plasma Physics via Computer Simulation (1991), ch. 4 and 15;
 *  cold-plasma dispersion and cutoff, Chen, Introduction to Plasma Physics, ch. 4.
 */

import { boris, electricWork } from "./plane-wave.ts"
import { mulberry32 } from "./pic.ts"

export const EM_C = 1
export const EM_WP = 1
export const EM_L = Math.PI * 2
export const EM_NG = 128
export const EM_DT = 0.02
export const EM_PPC = 8

export type EmKind = "vacuum" | "packet" | "plasma" | "beam" | "longitudinal" | "cutoff" | "noise"

export type EmBoundary = "periodic" | "wall"

export type EmState = {
  kind: EmKind
  boundary: EmBoundary
  x: Float64Array
  vx: Float64Array
  vy: Float64Array
  vz: Float64Array
  nx: number
  nFace: number
  L: number
  dx: number
  dt: number
  qm: number
  mass: number
  rho: Float64Array
  ex: Float64Array
  ey: Float64Array
  ez: Float64Array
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
  poynting: number
  neutrality: number
  driveAmp: number
  driveOmega: number
  /** Cumulative Poynting into the domain at the driven end, ∫ S_x(0) dt. */
  injected: number
  /** Cumulative Poynting leaving at the far end, ∫ S_x(L) dt. */
  outgoing: number
  /** Energy inserted by overwriting the boundary field after the Yee update. */
  wallJump: number
  /** (K + W) − (K + W)_0 − injected + outgoing. The closed residual. */
  account: number
}

/** Mathematical stability limit. The Nyquist mode is on this boundary, not inside the safe set. */
export const EM_CFL_LIMIT = 1
/** Strict margin used for a production step. c Δt/Δx = 1 is excluded. */
export const EM_CFL_SAFE = 0.95

export function emCfl(dx: number, dt: number, c = EM_C) {
  return (c * dt) / dx
}

export function emCflAllows(dx: number, dt: number, c = EM_C) {
  return emCfl(dx, dt, c) <= EM_CFL_SAFE + 1e-12
}

/** Horizontal position of a plotted sample, as a fraction of the width.
 *  Periodic node j sits at j/N, and the closure sample N repeats node 0 at the right edge.
 *  A wall uses N−1 because the last node is the boundary.
 */
export function fieldPlotFraction(index: number, nodes: number, periodic: boolean, stagger = 0) {
  const denom = periodic ? nodes : Math.max(nodes - 1, 1)
  return (index + stagger) / denom
}

export function emPlasmaStep(dt: number, omegaP = EM_WP) {
  return omegaP * dt
}

/** Continuum cold transverse root. c = 1 gives ω = sqrt(ω_p² + k²). */
export function coldDispersion(k: number, omegaP = EM_WP, c = EM_C) {
  return Math.sqrt(omegaP * omegaP + c * c * k * k)
}

/** κ = sin(k Δx/2) / (Δx/2). */
export function yeeKappa(k: number, dx: number) {
  return Math.sin((k * dx) / 2) / (dx / 2)
}

/** Ω = sqrt(ω_p² + κ²), then ω = (2/Δt) arcsin(Ω Δt/2). NaN when the CFL/plasma limit is crossed. */
export function yeeFrequency(k: number, dx: number, dt: number, omegaP = 0) {
  const omega = Math.hypot(yeeKappa(k, dx), omegaP)
  const arg = omega * dt * 0.5
  if (arg > 1) return Number.NaN
  return (2 / dt) * Math.asin(arg)
}

/** Principal CIC factor S(k) = [sin(ξ)/ξ]², ξ = k Δx/2. S(0) = 1. */
export function cicShape(k: number, dx: number) {
  const xi = (k * dx) / 2
  if (Math.abs(xi) < 1e-14) return 1
  const ratio = Math.sin(xi) / xi
  return ratio * ratio
}

/**
 * Cold transverse frequency with the Yee curl and the principal CIC form factor.
 * Ω² = κ² + ω_p² S(k)², then the leapfrog map. Birdsall and Langdon, ch. 8 and 15:
 * gather and deposit each multiply by S(k). Aliases are left out on purpose.
 */
export function shapeFrequency(k: number, dx: number, dt: number, omegaP = EM_WP) {
  return yeeFrequency(k, dx, dt, omegaP * cicShape(k, dx))
}

/** Leading alias weight [ξ / (ξ+π)]⁴ relative to the principal S(k)², for |p|=1. */
export function cicAliasRatio(k: number, dx: number) {
  const xi = (k * dx) / 2
  if (Math.abs(xi) < 1e-14) return 0
  const principal = Math.sin(xi) / xi
  const alias = Math.sin(xi) / (xi + Math.PI)
  const p2 = principal * principal
  const a2 = alias * alias
  return (a2 * a2) / (p2 * p2)
}

/** ∂f/∂x of the cutoff profile. */
export function cutoffSlope(x: number, length: number, omega: number, omegaP = EM_WP, c = EM_C) {
  const disc = omega * omega - omegaP * omegaP
  if (disc < 0) {
    const gamma = Math.sqrt(-disc) / c
    return (-gamma * Math.cosh(gamma * (length - x))) / Math.sinh(gamma * length)
  }
  const wave = Math.sqrt(disc) / c
  return (-wave * Math.cos(wave * (length - x))) / Math.sin(wave * length)
}
export function cutoffShape(x: number, length: number, omega: number, omegaP = EM_WP, c = EM_C) {
  const disc = omega * omega - omegaP * omegaP
  if (disc < 0) {
    const gamma = Math.sqrt(-disc) / c
    return Math.sinh(gamma * (length - x)) / Math.sinh(gamma * length)
  }
  const wave = Math.sqrt(disc) / c
  return Math.sin(wave * (length - x)) / Math.sin(wave * length)
}

export function mod(index: number, count: number) {
  const m = index % count
  return m < 0 ? m + count : m
}

function blank(
  kind: EmKind,
  boundary: EmBoundary,
  count: number,
  nx: number,
  length: number,
  dt: number,
): EmState {
  const nFace = boundary === "periodic" ? nx : nx - 1
  const dx = boundary === "periodic" ? length / nx : length / (nx - 1)
  return {
    kind,
    boundary,
    x: new Float64Array(count),
    vx: new Float64Array(count),
    vy: new Float64Array(count),
    vz: new Float64Array(count),
    nx,
    nFace,
    L: length,
    dx,
    dt,
    qm: -1,
    mass: count > 0 ? length / count : 0,
    rho: new Float64Array(nx),
    ex: new Float64Array(nFace),
    ey: new Float64Array(nx),
    ez: new Float64Array(nx),
    by: new Float64Array(nFace),
    bz: new Float64Array(nFace),
    jx: new Float64Array(nFace),
    jy: new Float64Array(nx),
    jz: new Float64Array(nx),
    time: 0,
    kinetic: 0,
    field: 0,
    total0: 0,
    halfK: 0,
    halfK0: 0,
    work: 0,
    gauss: 0,
    continuity: 0,
    poynting: 0,
    neutrality: 0,
    driveAmp: 0,
    driveOmega: 0,
    injected: 0,
    outgoing: 0,
    wallJump: 0,
    account: 0,
  }
}

function wrap(x: number, length: number) {
  const m = x % length
  return m < 0 ? m + length : m
}

function controlVolume(state: EmState, node: number) {
  if (state.boundary === "periodic") return state.dx
  if (node === 0 || node === state.nx - 1) return state.dx * 0.5
  return state.dx
}

/** ∫ f dx. Wall nodes own a half-cell. Periodic nodes own Δx. */
export function controlIntegral(state: EmState, values: Float64Array) {
  if (state.boundary === "periodic") {
    let sum = 0
    for (let j = 0; j < state.nx; j++) sum += values[j]
    return sum * state.dx
  }
  let sum = 0.5 * values[0] + 0.5 * values[state.nx - 1]
  for (let j = 1; j < state.nx - 1; j++) sum += values[j]
  return sum * state.dx
}

function gatherNode(values: Float64Array, x: number, state: EmState) {
  const u = x / state.dx
  let j = Math.floor(u)
  const xi = u - j
  if (state.boundary === "periodic") {
    j = mod(j, state.nx)
    return (1 - xi) * values[j] + xi * values[(j + 1) % state.nx]
  }
  if (j < 0) return values[0]
  if (j >= state.nx - 1) return values[state.nx - 1]
  return (1 - xi) * values[j] + xi * values[j + 1]
}

function gatherFace(values: Float64Array, x: number, state: EmState) {
  const u = x / state.dx - 0.5
  let j = Math.floor(u)
  const xi = u - j
  if (state.boundary === "periodic") {
    j = mod(j, state.nFace)
    return (1 - xi) * values[j] + xi * values[(j + 1) % state.nFace]
  }
  const last = state.nFace - 1
  if (last <= 0) return values[0]
  if (u <= 0) return values[0] + (values[1] - values[0]) * u
  if (u >= last) return values[last] + (values[last] - values[last - 1]) * (u - last)
  return (1 - xi) * values[j] + xi * values[j + 1]
}

function fieldsAt(state: EmState, x: number) {
  return {
    e: {
      x: gatherFace(state.ex, x, state),
      y: gatherNode(state.ey, x, state),
      z: gatherNode(state.ez, x, state),
    },
    b: {
      x: 0,
      y: gatherFace(state.by, x, state),
      z: gatherFace(state.bz, x, state),
    },
  }
}

/** Gather used by the particle push. Exported so the first-cell rule can be checked exactly. */
export function sampleFields(state: EmState, x: number) {
  return fieldsAt(state, x)
}

function faraday(state: EmState, dt: number) {
  const { dx, nFace, nx, boundary } = state
  for (let j = 0; j < nFace; j++) {
    const right = boundary === "periodic" ? (j + 1) % nx : j + 1
    state.bz[j] += -dt * ((state.ey[right] - state.ey[j]) / dx)
    state.by[j] += dt * ((state.ez[right] - state.ez[j]) / dx)
  }
}

function ampere(state: EmState, dt: number) {
  const { dx, nx, nFace, boundary } = state
  for (let j = 0; j < nFace; j++) state.ex[j] -= dt * state.jx[j]
  const j0 = boundary === "periodic" ? 0 : 1
  const j1 = boundary === "periodic" ? nx : nx - 1
  for (let j = j0; j < j1; j++) {
    const left = boundary === "periodic" ? mod(j - 1, nFace) : j - 1
    const right = boundary === "periodic" ? j : j
    state.ey[j] += -dt * ((state.bz[right] - state.bz[left]) / dx) - dt * state.jy[j]
    state.ez[j] += dt * ((state.by[right] - state.by[left]) / dx) - dt * state.jz[j]
  }
}

function enforceWall(state: EmState) {
  if (state.boundary !== "wall") return
  const last = state.nx - 1
  state.ey[0] = state.driveAmp * Math.cos(state.driveOmega * state.time)
  state.ey[last] = 0
  state.ez[0] = 0
  state.ez[last] = 0
}

function addShape(target: Map<number, number>, x: number, dx: number, amount: number) {
  const u = x / dx
  const j = Math.floor(u)
  const xi = u - j
  const left = 1 - xi
  if (left !== 0) target.set(j, (target.get(j) ?? 0) + amount * left)
  if (xi !== 0) target.set(j + 1, (target.get(j + 1) ?? 0) + amount * xi)
}

/** Esirkepov in one dimension. J at the face to the right of node j obeys continuity for this segment. */
export function addLongitudinal(state: EmState, x0: number, x1: number, charge: number, dt: number) {
  const delta = new Map<number, number>()
  const scale = charge / state.dx
  addShape(delta, x0, state.dx, -scale)
  addShape(delta, x1, state.dx, scale)
  let j0 = 0
  let j1 = -1
  for (const node of delta.keys()) {
    if (j1 < j0 || node < j0) j0 = node
    if (node > j1) j1 = node
  }
  if (j1 < j0) return
  let current = 0
  const periodic = state.boundary === "periodic"
  for (let node = j0; node <= j1; node++) {
    current += (-state.dx / dt) * (delta.get(node) ?? 0)
    const face = periodic ? mod(node, state.nFace) : node
    if (face >= 0 && face < state.nFace) state.jx[face] += current
  }
}

function addTransverse(state: EmState, x: number, vy: number, vz: number, charge: number) {
  const u = x / state.dx
  const j = Math.floor(u)
  const xi = u - j
  const paint = (node: number, weight: number) => {
    if (weight === 0) return
    const index = state.boundary === "periodic" ? mod(node, state.nx) : node
    if (index < 0 || index >= state.nx) return
    const vol = controlVolume(state, index)
    state.jy[index] += (charge * weight * vy) / vol
    state.jz[index] += (charge * weight * vz) / vol
  }
  paint(j, 1 - xi)
  paint(j + 1, xi)
}

function depositRho(state: EmState) {
  state.rho.fill(0)
  const count = state.x.length
  if (count === 0) {
    state.neutrality = 0
    return
  }
  const number = state.L / count
  for (let p = 0; p < count; p++) {
    const u = state.x[p] / state.dx
    const j = Math.floor(u)
    const xi = u - j
    const paint = (node: number, weight: number) => {
      if (weight === 0) return
      const index = state.boundary === "periodic" ? mod(node, state.nx) : node
      if (index < 0 || index >= state.nx) return
      state.rho[index] += number * weight
    }
    paint(j, 1 - xi)
    paint(j + 1, xi)
  }
  for (let j = 0; j < state.nx; j++) {
    const ne = state.rho[j] / controlVolume(state, j)
    state.rho[j] = 1 - ne
  }
  state.neutrality = Math.abs(controlIntegral(state, state.rho)) / state.L
}

function enforceGauss(state: EmState) {
  if (state.boundary !== "periodic") return
  let acc = 0
  for (let j = 0; j < state.nFace; j++) {
    acc += state.rho[j] * state.dx
    state.ex[j] = acc
  }
  let mean = 0
  for (let j = 0; j < state.nFace; j++) mean += state.ex[j]
  mean /= state.nFace
  for (let j = 0; j < state.nFace; j++) state.ex[j] -= mean
}

function gaussResidual(state: EmState) {
  let worst = 0
  const dx = state.dx
  if (state.boundary === "periodic") {
    for (let j = 0; j < state.nx; j++) {
      const left = mod(j - 1, state.nFace)
      const div = (state.ex[j] - state.ex[left]) / dx
      worst = Math.max(worst, Math.abs(div - state.rho[j]))
    }
    return worst
  }
  const half = dx * 0.5
  worst = Math.max(worst, Math.abs(state.ex[0] / half - state.rho[0]))
  const last = state.nx - 1
  const lastFace = state.nFace - 1
  worst = Math.max(worst, Math.abs(-state.ex[lastFace] / half - state.rho[last]))
  for (let j = 1; j < last; j++) {
    const div = (state.ex[j] - state.ex[j - 1]) / dx
    worst = Math.max(worst, Math.abs(div - state.rho[j]))
  }
  return worst
}

function continuityResidual(state: EmState, before: Float64Array, dt: number) {
  let worst = 0
  const dx = state.dx
  const record = (j: number, div: number) => {
    const residual = (state.rho[j] - before[j]) / dt + div
    worst = Math.max(worst, Math.abs(residual))
  }
  if (state.boundary === "periodic") {
    for (let j = 0; j < state.nx; j++) {
      const left = mod(j - 1, state.nFace)
      record(j, (state.jx[j] - state.jx[left]) / dx)
    }
    return worst
  }
  const half = dx * 0.5
  record(0, state.jx[0] / half)
  const last = state.nx - 1
  for (let j = 1; j < last; j++) record(j, (state.jx[j] - state.jx[j - 1]) / dx)
  record(last, -state.jx[state.nFace - 1] / half)
  return worst
}

/** E and a Faraday-advanced B, both at the integer time. Does not change the state.
 *  Wall nodes are half-cells. Face quantities keep a full Δx. */
export function integerFieldEnergy(state: EmState) {
  const by = state.by.slice()
  const bz = state.bz.slice()
  const dx = state.dx
  const dt = state.dt * 0.5
  const { nx, nFace, boundary } = state
  for (let j = 0; j < nFace; j++) {
    const right = boundary === "periodic" ? (j + 1) % nx : j + 1
    bz[j] += -dt * ((state.ey[right] - state.ey[j]) / dx)
    by[j] += dt * ((state.ez[right] - state.ez[j]) / dx)
  }
  let sum = 0
  for (let j = 0; j < nFace; j++) {
    sum += (state.ex[j] * state.ex[j] + by[j] * by[j] + bz[j] * bz[j]) * dx
  }
  for (let j = 0; j < nx; j++) {
    const vol = controlVolume(state, j)
    sum += (state.ey[j] * state.ey[j] + state.ez[j] * state.ez[j]) * vol
  }
  return 0.5 * sum
}

function halfKinetic(state: EmState) {
  let sum = 0
  for (let p = 0; p < state.x.length; p++) {
    sum += state.vx[p] * state.vx[p] + state.vy[p] * state.vy[p] + state.vz[p] * state.vz[p]
  }
  return 0.5 * state.mass * sum
}

function syncKinetic(state: EmState) {
  const half = state.dt * 0.5
  let sum = 0
  for (let p = 0; p < state.x.length; p++) {
    const field = fieldsAt(state, state.x[p])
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

function meanPoynting(state: EmState) {
  let sum = 0
  if (state.boundary === "periodic") {
    for (let j = 0; j < state.nx; j++) {
      const left = mod(j - 1, state.nFace)
      const right = mod(j, state.nFace)
      const bz = 0.5 * (state.bz[right] + state.bz[left])
      const by = 0.5 * (state.by[right] + state.by[left])
      sum += state.ey[j] * bz - state.ez[j] * by
    }
    return sum / state.nx
  }
  let n = 0
  for (let j = 1; j < state.nx - 1; j++) {
    const bz = 0.5 * (state.bz[j] + state.bz[j - 1])
    const by = 0.5 * (state.by[j] + state.by[j - 1])
    sum += state.ey[j] * bz - state.ez[j] * by
    n += 1
  }
  return n > 0 ? sum / n : 0
}

function note(state: EmState) {
  state.kinetic = syncKinetic(state)
  state.halfK = halfKinetic(state)
  state.field = integerFieldEnergy(state)
  state.poynting = meanPoynting(state)
  state.gauss = gaussResidual(state)
}

function placeUniform(state: EmState) {
  const count = state.x.length
  for (let p = 0; p < count; p++) state.x[p] = ((p + 0.5) * state.L) / count
}

function rewindHalf(state: EmState) {
  const half = state.dt * 0.5
  faraday(state, half)
  for (let p = 0; p < state.x.length; p++) {
    const field = fieldsAt(state, state.x[p])
    const qm = state.qm
    const ax = qm * (field.e.x + state.vy[p] * field.b.z - state.vz[p] * field.b.y)
    const ay = qm * (field.e.y + state.vz[p] * field.b.x - state.vx[p] * field.b.z)
    const az = qm * (field.e.z + state.vx[p] * field.b.y - state.vy[p] * field.b.x)
    state.vx[p] -= ax * half
    state.vy[p] -= ay * half
    state.vz[p] -= az * half
  }
  faraday(state, -half)
}

function finish(state: EmState) {
  if (state.x.length > 0) depositRho(state)
  enforceGauss(state)
  if (state.kind === "longitudinal" || state.kind === "noise") rewindHalf(state)
  enforceWall(state)
  note(state)
  state.total0 = state.kinetic + state.field
  state.halfK0 = state.halfK
  state.work = 0
  state.gauss = gaussResidual(state)
  return state
}

export function createEmpic(
  kind: EmKind,
  options: {
    ng?: number
    ppc?: number
    L?: number
    dt?: number
    dx?: number
    amplitude?: number
    k?: number
    v0?: number
    omega?: number
    sigma?: number
    seed?: number
    prepared?: boolean
  } = {},
) {
  const boundary: EmBoundary = kind === "cutoff" ? "wall" : "periodic"
  const dt = options.dt ?? EM_DT
  const ppc = options.ppc ?? (kind === "vacuum" || kind === "packet" ? 0 : EM_PPC)
  let nx = options.ng ?? EM_NG
  let length = options.L ?? EM_L
  if (boundary === "wall") {
    const dx = options.dx ?? 0.05
    length = options.L ?? 4
    nx = Math.round(length / dx) + 1
    length = (nx - 1) * dx
  }
  const count = boundary === "periodic" ? nx * ppc : (nx - 1) * ppc
  const state = blank(kind, boundary, count, nx, length, dt)
  const amp = options.amplitude ?? 1e-4
  if (kind === "vacuum") initVacuum(state, options.k ?? (Math.PI * 2) / length, amp)
  else if (kind === "packet") initPacket(state, options.amplitude ?? 0.25, options.sigma ?? length / 8)
  else if (kind === "plasma") initPlasma(state, options.k ?? (Math.PI * 2) / length, amp)
  else if (kind === "beam") initBeam(state, options.v0 ?? 0.05)
  else if (kind === "noise") initNoise(state, options.seed ?? 214)
  else if (kind === "longitudinal") initLongitudinal(state, options.k ?? (Math.PI * 2) / length, options.amplitude ?? 0.01)
  else if (kind === "cutoff") initCutoff(state, options.omega ?? 0.5, options.amplitude ?? 0.001, options.prepared !== false)
  return finish(state)
}

function initVacuum(state: EmState, k: number, amp: number) {
  const omega = yeeFrequency(k, state.dx, state.dt, 0)
  for (let j = 0; j < state.nx; j++) state.ey[j] = amp * Math.cos(k * j * state.dx)
  for (let j = 0; j < state.nFace; j++) {
    const x = (j + 0.5) * state.dx
    state.bz[j] = amp * Math.cos(k * x + omega * state.dt * 0.5)
  }
}

function initPacket(state: EmState, amp: number, sigma: number) {
  const x0 = state.L * 0.25
  const shift = EM_C * state.dt * 0.5
  for (let j = 0; j < state.nx; j++) {
    const d = (j * state.dx - x0) / sigma
    state.ey[j] = amp * Math.exp(-0.5 * d * d)
  }
  for (let j = 0; j < state.nFace; j++) {
    const d = ((j + 0.5) * state.dx + shift - x0) / sigma
    state.bz[j] = amp * Math.exp(-0.5 * d * d)
  }
}

function initPlasma(state: EmState, k: number, amp: number) {
  placeUniform(state)
  const omega = yeeFrequency(k, state.dx, state.dt, EM_WP)
  const kappa = yeeKappa(k, state.dx)
  const big = Math.hypot(kappa, EM_WP)
  const bAmp = (kappa / big) * amp
  const vAmp = -amp / big
  const s = Math.sin(omega * state.dt * 0.5)
  for (let j = 0; j < state.nx; j++) state.ey[j] = amp * Math.cos(k * j * state.dx)
  for (let j = 0; j < state.nFace; j++) {
    const x = (j + 0.5) * state.dx
    state.bz[j] = -bAmp * s * Math.sin(k * x)
  }
  for (let p = 0; p < state.x.length; p++) state.vy[p] = vAmp * -s * Math.cos(k * state.x[p])
}

function initBeam(state: EmState, v0: number) {
  placeUniform(state)
  const omega = yeeFrequency(0, state.dx, state.dt, EM_WP)
  const vHalf = v0 * Math.cos(omega * state.dt * 0.5)
  for (let p = 0; p < state.x.length; p++) state.vx[p] = vHalf
}

function initNoise(state: EmState, seed: number) {
  const rand = mulberry32(seed)
  for (let p = 0; p < state.x.length; p++) state.x[p] = rand() * state.L
}

function initLongitudinal(state: EmState, k: number, amp: number) {
  placeUniform(state)
  for (let p = 0; p < state.x.length; p++) {
    const x0 = state.x[p]
    state.x[p] = wrap(x0 + amp * Math.sin(k * x0), state.L)
  }
}

function initCutoff(state: EmState, omega: number, amp: number, prepared: boolean) {
  state.driveAmp = amp
  state.driveOmega = omega
  placeUniform(state)
  if (!prepared) return
  const s = Math.sin(omega * state.dt * 0.5)
  for (let j = 0; j < state.nx; j++) {
    const shape = cutoffShape(j * state.dx, state.L, omega)
    state.ey[j] = amp * shape
  }
  for (let j = 0; j < state.nFace; j++) {
    const x = (j + 0.5) * state.dx
    state.bz[j] = (amp / omega) * s * cutoffSlope(x, state.L, omega)
  }
  for (let p = 0; p < state.x.length; p++) {
    const shape = cutoffShape(state.x[p], state.L, omega)
    state.vy[p] = (shape * amp * s) / omega
  }
}

function reflect(state: EmState, x0: number, x1: number, vx: number, charge: number, dt: number) {
  let from = x0
  let to = x1
  let speed = vx
  for (let guard = 0; guard < 4; guard++) {
    if (to >= 0 && to <= state.L) {
      addLongitudinal(state, from, to, charge, dt)
      return { x: to, vx: speed }
    }
    const hit = to < 0 ? 0 : state.L
    addLongitudinal(state, from, hit, charge, dt)
    const extra = to < 0 ? -to : to - state.L
    speed = -speed
    from = hit
    to = to < 0 ? extra : state.L - extra
    if (extra > state.L) break
  }
  return { x: Math.min(state.L, Math.max(0, to)), vx: speed }
}

export function stepEmpic(state: EmState, dt = state.dt) {
  const before = state.rho.slice()
  state.jx.fill(0)
  state.jy.fill(0)
  state.jz.fill(0)
  faraday(state, dt * 0.5)
  const charge = -state.mass
  const eyEdge = state.boundary === "wall" ? state.ey[0] : 0
  const ezEdge = state.boundary === "wall" ? state.ez[0] : 0
  const eyFar = state.boundary === "wall" ? state.ey[state.nx - 1] : 0
  const ezFar = state.boundary === "wall" ? state.ez[state.nx - 1] : 0
  for (let p = 0; p < state.x.length; p++) {
    const x0 = state.x[p]
    const field = fieldsAt(state, x0)
    const beforeP = {
      x: x0,
      y: 0,
      z: 0,
      vx: state.vx[p],
      vy: state.vy[p],
      vz: state.vz[p],
      q: -1,
      m: 1,
    }
    const after = boris(beforeP, field.e, field.b, dt)
    state.work += state.mass * electricWork(beforeP, after, field.e, dt)
    const xStraight = x0 + after.vx * dt
    const mid = x0 + 0.5 * (xStraight - x0)
    addTransverse(state, state.boundary === "periodic" ? wrap(mid, state.L) : Math.min(state.L, Math.max(0, mid)), after.vy, after.vz, charge)
    if (state.boundary === "periodic") {
      addLongitudinal(state, x0, xStraight, charge, dt)
      state.x[p] = wrap(xStraight, state.L)
    } else {
      const bounced = reflect(state, x0, xStraight, after.vx, charge, dt)
      state.x[p] = bounced.x
      after.vx = bounced.vx
    }
    state.vx[p] = after.vx
    state.vy[p] = after.vy
    state.vz[p] = after.vz
  }
  faraday(state, dt * 0.5)
  let fluxIn = 0
  let fluxOut = 0
  if (state.boundary === "wall") {
    const face = state.nFace - 1
    fluxIn = eyEdge * state.bz[0] - ezEdge * state.by[0]
    fluxOut = eyFar * state.bz[face] - ezFar * state.by[face]
  }
  ampere(state, dt)
  state.time += dt
  const held = state.boundary === "wall" ? syncKinetic(state) + integerFieldEnergy(state) : 0
  enforceWall(state)
  if (state.x.length > 0) depositRho(state)
  state.continuity = state.x.length > 0 ? continuityResidual(state, before, dt) : 0
  note(state)
  if (state.boundary === "wall") {
    state.injected += fluxIn * dt
    state.outgoing += fluxOut * dt
    state.wallJump += state.kinetic + state.field - held
  }
  state.account = state.kinetic + state.field - state.total0 - state.injected + state.outgoing
}

export function energyError(state: EmState) {
  const total = state.kinetic + state.field
  const scale = Math.max(Math.abs(state.total0), 1e-16)
  return Math.abs(total - state.total0) / scale
}

export function workGap(state: EmState) {
  return Math.abs(state.halfK - state.halfK0 - state.work)
}

export function fieldCentroid(state: EmState) {
  let weight = 0
  let moment = 0
  for (let j = 0; j < state.nx; j++) {
    const sample = state.ey[j] * state.ey[j]
    weight += sample
    moment += sample * j * state.dx
  }
  return weight > 0 ? moment / weight : 0
}

export function modeCoeff(values: Float64Array, k: number, dx: number, sine: boolean) {
  let sum = 0
  for (let j = 0; j < values.length; j++) {
    const phase = k * j * dx
    sum += values[j] * (sine ? Math.sin(phase) : Math.cos(phase))
  }
  return (2 * sum) / values.length
}

export function meanOf(values: Float64Array) {
  let sum = 0
  for (let i = 0; i < values.length; i++) sum += values[i]
  return sum / values.length
}

export function maxAbs(values: ArrayLike<number>) {
  let worst = 0
  for (let i = 0; i < values.length; i++) worst = Math.max(worst, Math.abs(values[i]))
  return worst
}
