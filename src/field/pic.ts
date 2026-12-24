/** 1D electrostatic particle-in-cell. Not a Maxwell solver and not the vacuum wave.
 *
 *  Vlasov–Poisson, electrons plus a uniform fixed ion background:
 *    ∂f/∂t + v ∂f/∂x + (q/m) E ∂f/∂v = 0
 *    ∂E/∂x = ρ/ε0 = n_i − n_e
 *    dv/dt = (q/m) E
 *
 *  Normalization: e = m_e = ε0 = n_0 = 1, so ω_p = 1. Electron q/m = −1.
 *  Ions are immobile with n_i = 1. Time is in ω_p⁻¹. The box length is chosen per run.
 *
 *  Method is the ES1 cycle in Birdsall and Langdon, Plasma Physics via Computer
 *  Simulation (1991), ch. 2–4: cloud-in-cell deposit and gather, periodic Poisson
 *  by FFT with the three-point Laplacian, leapfrog with a half-step start.
 *  Finite-grid and finite-Δt limits are the same book, Part 2.
 *  Momentum-conserving CIC does not make K + W an exact invariant.
 */

export const PIC_L = Math.PI * 2
export const PIC_NG = 64
export const PIC_PPC = 16
export const PIC_DT = 0.05
export const PIC_QM = -1
export const PIC_WP = 1

export type PicKind = "equilibrium" | "drift" | "oscillation" | "twostream" | "noise"

export type PicState = {
  kind: PicKind
  x: Float64Array
  v: Float64Array
  ng: number
  L: number
  dx: number
  qm: number
  mass: number
  rho: Float64Array
  phi: Float64Array
  eHalf: Float64Array
  eNode: Float64Array
  frozen: Float64Array | null
  feedback: boolean
  time: number
  dt: number
  kinetic: number
  field: number
  total0: number
  gauss: number
  neutrality: number
}

export function wrap1(x: number, length: number) {
  const m = x % length
  return m < 0 ? m + length : m
}

export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Unnormalized complex FFT. Inverse divides by n. */
export function fft(re: Float64Array, im: Float64Array, inverse: boolean) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      const tr = re[i]
      const ti = im[i]
      re[i] = re[j]
      im[i] = im[j]
      re[j] = tr
      im[j] = ti
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((Math.PI * 2) / len) * (inverse ? 1 : -1)
    const wlenRe = Math.cos(ang)
    const wlenIm = Math.sin(ang)
    const half = len >> 1
    for (let i = 0; i < n; i += len) {
      let wRe = 1
      let wIm = 0
      for (let k = 0; k < half; k++) {
        const odd = i + k + half
        const even = i + k
        const vRe = re[odd] * wRe - im[odd] * wIm
        const vIm = re[odd] * wIm + im[odd] * wRe
        re[odd] = re[even] - vRe
        im[odd] = im[even] - vIm
        re[even] = re[even] + vRe
        im[even] = im[even] + vIm
        const nextRe = wRe * wlenRe - wIm * wlenIm
        wIm = wRe * wlenIm + wIm * wlenRe
        wRe = nextRe
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n
      im[i] /= n
    }
  }
}

/** Amplitude of sin(2π j / n) in a grid array. A pure sine of amplitude A returns A. */
export function sineCoeff(values: Float64Array) {
  const n = values.length
  let s = 0
  for (let j = 0; j < n; j++) s += values[j] * Math.sin((Math.PI * 2 * j) / n)
  return (2 * s) / n
}

export function cosineCoeff(values: Float64Array) {
  const n = values.length
  let s = 0
  for (let j = 0; j < n; j++) s += values[j] * Math.cos((Math.PI * 2 * j) / n)
  return (2 * s) / n
}

function blank(kind: PicKind, count: number, ng: number, length: number, dt: number, feedback: boolean): PicState {
  return {
    kind,
    x: new Float64Array(count),
    v: new Float64Array(count),
    ng,
    L: length,
    dx: length / ng,
    qm: PIC_QM,
    mass: length / count,
    rho: new Float64Array(ng),
    phi: new Float64Array(ng),
    eHalf: new Float64Array(ng),
    eNode: new Float64Array(ng),
    frozen: null,
    feedback,
    time: 0,
    dt,
    kinetic: 0,
    field: 0,
    total0: 0,
    gauss: 0,
    neutrality: 0,
  }
}

/** Quiet uniform electrons. Spacing L/N, so CIC density is flat when N/ng is an integer. */
function placeUniform(state: PicState) {
  const n = state.x.length
  for (let p = 0; p < n; p++) state.x[p] = ((p + 0.5) * state.L) / n
}

export function deposit(state: PicState) {
  const n = state.x.length
  const ng = state.ng
  const dx = state.dx
  const rho = state.rho
  rho.fill(0)
  const share = ng / n
  for (let p = 0; p < n; p++) {
    const u = wrap1(state.x[p], state.L) / dx
    let j = Math.floor(u)
    let xi = u - j
    if (j >= ng) {
      j = 0
      xi = 0
    }
    const right = (j + 1) % ng
    rho[j] += share * (1 - xi)
    rho[right] += share * xi
  }
  let mean = 0
  for (let j = 0; j < ng; j++) {
    rho[j] = 1 - rho[j]
    mean += rho[j]
  }
  state.neutrality = Math.abs(mean / ng)
}

/** Three-point periodic Poisson. K = 2 sin(k Δx/2) / Δx. Mean ρ is removed so a solution exists. */
export function poisson(state: PicState) {
  const ng = state.ng
  const dx = state.dx
  const re = new Float64Array(ng)
  const im = new Float64Array(ng)
  let mean = 0
  for (let j = 0; j < ng; j++) mean += state.rho[j]
  mean /= ng
  for (let j = 0; j < ng; j++) re[j] = state.rho[j] - mean
  fft(re, im, false)
  for (let m = 0; m < ng; m++) {
    const signed = m <= ng / 2 ? m : m - ng
    if (signed === 0) {
      re[m] = 0
      im[m] = 0
      continue
    }
    const theta = (Math.PI * signed) / ng
    const kfd = (2 * Math.sin(theta)) / dx
    const inv = 1 / (kfd * kfd)
    re[m] *= inv
    im[m] *= inv
  }
  fft(re, im, true)
  const phi = state.phi
  const eHalf = state.eHalf
  const eNode = state.eNode
  for (let j = 0; j < ng; j++) phi[j] = re[j]
  for (let j = 0; j < ng; j++) eHalf[j] = -(phi[(j + 1) % ng] - phi[j]) / dx
  let worst = 0
  let energy = 0
  for (let j = 0; j < ng; j++) {
    const left = (j - 1 + ng) % ng
    const div = (eHalf[j] - eHalf[left]) / dx
    worst = Math.max(worst, Math.abs(div - (state.rho[j] - mean)))
    eNode[j] = 0.5 * (eHalf[left] + eHalf[j])
    energy += eHalf[j] * eHalf[j]
  }
  state.gauss = worst
  state.field = 0.5 * energy * dx
}

export function gather(state: PicState, x: number, field = state.eNode) {
  const dx = state.dx
  const ng = state.ng
  const u = wrap1(x, state.L) / dx
  let j = Math.floor(u)
  let xi = u - j
  if (j >= ng) {
    j = 0
    xi = 0
  }
  return (1 - xi) * field[j] + xi * field[(j + 1) % ng]
}

function note(state: PicState) {
  const field = state.feedback || !state.frozen ? state.eNode : state.frozen
  let kinetic = 0
  const half = state.dt * 0.5
  for (let p = 0; p < state.x.length; p++) {
    const e = gather(state, state.x[p], field)
    const vSync = state.v[p] + state.qm * e * half
    kinetic += vSync * vSync
  }
  state.kinetic = 0.5 * state.mass * kinetic
  if (!state.feedback && state.frozen) {
    let energy = 0
    const ng = state.ng
    const dx = state.dx
    for (let j = 0; j < ng; j++) {
      const left = state.frozen[(j - 1 + ng) % ng]
      const here = state.frozen[j]
      const staggered = 0.5 * (left + here)
      energy += staggered * staggered
    }
    state.field = 0.5 * energy * dx
  }
}

function push(state: PicState, dt: number) {
  const field = state.feedback || !state.frozen ? state.eNode : state.frozen
  const qm = state.qm
  const length = state.L
  for (let p = 0; p < state.x.length; p++) {
    const e = gather(state, state.x[p], field)
    state.v[p] += qm * e * dt
    state.x[p] = wrap1(state.x[p] + state.v[p] * dt, length)
  }
  state.time += dt
}

/** One leapfrog step. v is at the half-step, x and E at the integer time. */
export function stepPic(state: PicState, dt = state.dt) {
  deposit(state)
  poisson(state)
  note(state)
  push(state, dt)
}

export function energyError(state: PicState) {
  const total = state.kinetic + state.field
  if (Math.abs(state.total0) < 1e-14) return Math.abs(total - state.total0)
  return Math.abs(total - state.total0) / Math.abs(state.total0)
}

function finish(state: PicState) {
  deposit(state)
  poisson(state)
  if (!state.feedback) state.frozen = state.eNode.slice()
  // v holds v(0). The leapfrog state is v(−Δt/2) = v(0) − a(0) Δt/2.
  const half = state.dt * 0.5
  for (let p = 0; p < state.x.length; p++) {
    const e = gather(state, state.x[p])
    state.v[p] -= state.qm * e * half
  }
  note(state)
  state.total0 = state.kinetic + state.field
  return state
}

export function createPic(
  kind: PicKind,
  options: {
    ng?: number
    ppc?: number
    L?: number
    dt?: number
    amplitude?: number
    v0?: number
    seed?: number
    feedback?: boolean
  } = {},
) {
  const ng = options.ng ?? PIC_NG
  const ppc = options.ppc ?? PIC_PPC
  const length = options.L ?? PIC_L
  const dt = options.dt ?? PIC_DT
  const count = ng * ppc
  const feedback = options.feedback !== false
  const state = blank(kind, count, ng, length, dt, feedback)
  if (kind === "noise") {
    const rand = mulberry32(options.seed ?? 214)
    for (let p = 0; p < count; p++) state.x[p] = rand() * length
  } else if (kind === "twostream") {
    loadTwoStream(state, options.amplitude ?? 1e-4, options.v0 ?? Math.sqrt(3 / 8))
    return finish(state)
  } else {
    placeUniform(state)
  }
  if (kind === "drift") {
    const v0 = options.v0 ?? 0.2
    for (let p = 0; p < count; p++) state.v[p] = v0
  } else if (kind === "oscillation") {
    const alpha = options.amplitude ?? 0.01
    const k = (Math.PI * 2) / length
    for (let p = 0; p < count; p++) {
      const x0 = state.x[p]
      state.x[p] = wrap1(x0 + alpha * Math.sin(k * x0), length)
    }
  }
  return finish(state)
}

/** Cold equal beams. ω² branches from 1 = (ω_p²/2) [1/(ω−kv0)² + 1/(ω+kv0)²]. */
export function twoStreamOmega2(k: number, v0: number, omegaP = PIC_WP) {
  const a2 = (k * v0) * (k * v0)
  const wp2 = omegaP * omegaP
  const root = Math.sqrt(wp2 * wp2 + 8 * wp2 * a2)
  return {
    plus: (2 * a2 + wp2 + root) / 2,
    minus: (2 * a2 + wp2 - root) / 2,
  }
}

export function twoStreamGrowth(k: number, v0: number, omegaP = PIC_WP) {
  const slow = twoStreamOmega2(k, v0, omegaP).minus
  return slow < 0 ? Math.sqrt(-slow) : 0
}

function loadTwoStream(state: PicState, amplitude: number, v0: number) {
  const count = state.x.length
  const half = count >> 1
  const k = (Math.PI * 2) / state.L
  const gamma = twoStreamGrowth(k, v0)
  for (let i = 0; i < half; i++) {
    const x0 = ((i + 0.5) * state.L) / half
    const plus = eigenShift(k, v0, gamma, amplitude, x0)
    const minus = eigenShift(k, -v0, gamma, amplitude, x0)
    state.x[i] = wrap1(x0 + plus.disp, state.L)
    state.v[i] = v0 + plus.vel
    state.x[i + half] = wrap1(x0 + minus.disp, state.L)
    state.v[i + half] = -v0 + minus.vel
  }
}

/** ξ = E / (ω − k v_s)² with q/m = −1 and ω = iγ.
 *  δv = Re[(γ + i k v_s) ξ̂ e^{ikx}], so the Doppler piece −k v_s times the quadrature of ξ is required.
 */
function eigenShift(k: number, vs: number, gamma: number, amplitude: number, x: number) {
  const wr = -k * vs
  const wi = gamma
  const re = wr * wr - wi * wi
  const im = 2 * wr * wi
  const mag = re * re + im * im
  const xiRe = amplitude * (re / mag)
  const xiIm = amplitude * (-im / mag)
  const c = Math.cos(k * x)
  const s = Math.sin(k * x)
  const disp = xiRe * c - xiIm * s
  const quad = xiIm * c + xiRe * s
  const vel = gamma * disp - k * vs * quad
  return { disp, vel }
}

export function twoStreamMode(k: number, vs: number, amplitude: number, x: number) {
  return eigenShift(k, vs, twoStreamGrowth(k, Math.abs(vs)), amplitude, x)
}

export function cloneFrozen(state: PicState): PicState {
  const twin = blank(state.kind, state.x.length, state.ng, state.L, state.dt, false)
  twin.x.set(state.x)
  twin.v.set(state.v)
  twin.rho.set(state.rho)
  twin.phi.set(state.phi)
  twin.eHalf.set(state.eHalf)
  twin.eNode.set(state.eNode)
  twin.frozen = state.eNode.slice()
  twin.time = state.time
  twin.kinetic = state.kinetic
  twin.field = state.field
  twin.total0 = state.total0
  twin.gauss = state.gauss
  twin.neutrality = state.neutrality
  return twin
}

export function meanSeparation(a: PicState, b: PicState) {
  const n = Math.min(a.x.length, b.x.length)
  const length = a.L
  let sum = 0
  for (let p = 0; p < n; p++) {
    let d = Math.abs(a.x[p] - b.x[p])
    if (d > length * 0.5) d = length - d
    sum += d
  }
  return sum / n
}

/** Leapfrog frequency of ξ̈ = −ω0² ξ. Requires ω0 Δt < 2. */
export function leapfrogFrequency(omega0: number, dt: number) {
  return (2 / dt) * Math.asin((omega0 * dt) / 2)
}

/** One particle in a uniform prescribed acceleration. v is the incoming half-step. */
export function leapfrogUniform(x: number, v: number, accel: number, dt: number, steps: number) {
  for (let n = 0; n < steps; n++) {
    v += accel * dt
    x += v * dt
  }
  return { x, v }
}
