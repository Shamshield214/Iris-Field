import { fluxFlow, psiFlux, shearFlow, type Sample } from "./flows.ts"

/** Passive tracer versus the baseline relaxation. Same field, same start, same clock.
 *  Passive:  dx/dt = u(x, t)
 *  Relaxation: dv/dt = λ (u(x, t) − v),  dx/dt = v
 *  λ is the canvas rate (3.3 flux, 2.5 shear). No pointer, no speed cap.
 *  Passive step is Heun. Relaxation step is the canvas split: exact exponential
 *  in v with u frozen, then x += v_end Δt.
 */

export type Vec = { x: number; y: number }

export type Phase = { x: number; y: number; vx: number; vy: number }

export type FieldFn = (x: number, y: number, t: number) => Vec

export const RELAX_RATE = { flux: 3.3, shear: 2.5 } as const

/** Spatial period of the prescribed stream function. */
export const FIELD_PERIOD = { flux: 2 / 1.25, shear: 2 / 1.35 } as const

const K_FLUX = Math.PI * 1.25
const scratch: Sample = { x: 0, y: 0, scalar: 0 }

export function wrap(x: number, length: number) {
  const w = x % length
  return w < 0 ? w + length : w
}

export function toroidal(ax: number, ay: number, bx: number, by: number, length: number) {
  let dx = ax - bx
  let dy = ay - by
  dx -= length * Math.round(dx / length)
  dy -= length * Math.round(dy / length)
  return Math.hypot(dx, dy)
}

export function alignment(vx: number, vy: number, ux: number, uy: number) {
  const a = Math.hypot(vx, vy)
  const b = Math.hypot(ux, uy)
  if (a < 1e-14 || b < 1e-14) return 1
  return (vx * ux + vy * uy) / (a * b)
}

export function uniformField(speed = 1): FieldFn {
  return () => ({ x: speed, y: 0 })
}

/** Steady rotation. Passive orbits are circles: exact solution in `rotationExact`. */
export function rotationField(omega: number): FieldFn {
  return (_x, y) => ({ x: omega * y, y: -omega * _x })
}

export function rotationExact(x0: number, y0: number, omega: number, t: number): Vec {
  const c = Math.cos(omega * t)
  const s = Math.sin(omega * t)
  return { x: x0 * c + y0 * s, y: -x0 * s + y0 * c }
}

/** v(0) = 0, u = (speed, 0). Position uses the integral of v, not the canvas split. */
export function uniformRelaxExact(x0: number, t: number, lambda: number, speed = 1) {
  const decay = Math.exp(-lambda * t)
  return {
    x: x0 + speed * (t - (1 - decay) / lambda),
    v: speed * (1 - decay),
  }
}

export function fluxField(x: number, y: number, t: number): Vec {
  fluxFlow(x, y, t, scratch)
  return { x: scratch.x, y: scratch.y }
}

export function shearField(x: number, y: number, t: number): Vec {
  shearFlow(x, y, t, scratch)
  return { x: scratch.x, y: scratch.y }
}

function sample(field: FieldFn, x: number, y: number, t: number, box: number | null): Vec {
  if (box !== null) {
    x = wrap(x, box)
    y = wrap(y, box)
  }
  return field(x, y, t)
}

export function stepIdeal(field: FieldFn, state: Phase, t: number, dt: number, box: number | null): Phase {
  const k1 = sample(field, state.x, state.y, t, box)
  const k2 = sample(field, state.x + dt * k1.x, state.y + dt * k1.y, t + dt, box)
  let x = state.x + (dt * (k1.x + k2.x)) / 2
  let y = state.y + (dt * (k1.y + k2.y)) / 2
  if (box !== null) {
    x = wrap(x, box)
    y = wrap(y, box)
  }
  const u = sample(field, x, y, t + dt, box)
  return { x, y, vx: u.x, vy: u.y }
}

export function stepRelax(
  field: FieldFn,
  state: Phase,
  t: number,
  dt: number,
  lambda: number,
  box: number | null,
): Phase {
  const u = sample(field, state.x, state.y, t, box)
  const blend = 1 - Math.exp(-lambda * dt)
  const vx = state.vx + (u.x - state.vx) * blend
  const vy = state.vy + (u.y - state.vy) * blend
  let x = state.x + vx * dt
  let y = state.y + vy * dt
  if (box !== null) {
    x = wrap(x, box)
    y = wrap(y, box)
  }
  return { x, y, vx, vy }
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

/** Identical phase points. Velocity starts on the field, so only the later rule can separate them. */
export function seededPair(count: number, seed: number, box: number, field: FieldFn, t = 0): Phase[] {
  const rand = mulberry32(seed)
  const states: Phase[] = []
  for (let i = 0; i < count; i++) {
    const x = rand() * box
    const y = rand() * box
    const u = field(x, y, t)
    states.push({ x, y, vx: u.x, vy: u.y })
  }
  return states
}

export function clonePhases(states: Phase[]): Phase[] {
  return states.map((state) => ({ ...state }))
}

export type PairReport = {
  separationMean: number
  separationMax: number
  alignIdeal: number
  alignRelax: number
  ideal: Phase[]
  relax: Phase[]
}

export function runPair(
  field: FieldFn,
  start: Phase[],
  t0: number,
  dt: number,
  steps: number,
  lambda: number,
  box: number | null,
): PairReport {
  const ideal = clonePhases(start)
  const relax = clonePhases(start)
  let t = t0
  for (let n = 0; n < steps; n++) {
    for (let i = 0; i < ideal.length; i++) {
      ideal[i] = stepIdeal(field, ideal[i], t, dt, box)
      relax[i] = stepRelax(field, relax[i], t, dt, lambda, box)
    }
    t += dt
  }
  let sum = 0
  let max = 0
  let alignI = 0
  let alignR = 0
  const length = box ?? 0
  for (let i = 0; i < ideal.length; i++) {
    const dist =
      box === null
        ? Math.hypot(ideal[i].x - relax[i].x, ideal[i].y - relax[i].y)
        : toroidal(ideal[i].x, ideal[i].y, relax[i].x, relax[i].y, length)
    sum += dist
    if (dist > max) max = dist
    const ui = sample(field, ideal[i].x, ideal[i].y, t, box)
    const ur = sample(field, relax[i].x, relax[i].y, t, box)
    alignI += alignment(ideal[i].vx, ideal[i].vy, ui.x, ui.y)
    alignR += alignment(relax[i].vx, relax[i].vy, ur.x, ur.y)
  }
  const n = ideal.length || 1
  return {
    separationMean: sum / n,
    separationMax: max,
    alignIdeal: alignI / n,
    alignRelax: alignR / n,
    ideal,
    relax,
  }
}

export function integrateIdeal(
  field: FieldFn,
  state: Phase,
  t0: number,
  dt: number,
  steps: number,
  box: number | null,
) {
  let s = state
  let t = t0
  for (let n = 0; n < steps; n++) {
    s = stepIdeal(field, s, t, dt, box)
    t += dt
  }
  return s
}

export function integrateRelax(
  field: FieldFn,
  state: Phase,
  t0: number,
  dt: number,
  steps: number,
  lambda: number,
  box: number | null,
) {
  let s = state
  let t = t0
  for (let n = 0; n < steps; n++) {
    s = stepRelax(field, s, t, dt, lambda, box)
    t += dt
  }
  return s
}

/** Velocity from ψ with a chosen central stencil. The canvas keeps ε = 2e-3. */
export function fluxFromStencil(x: number, y: number, t: number, eps: number): Vec {
  const dpsiv = (psiFlux(x, y + eps, t) - psiFlux(x, y - eps, t)) / (2 * eps)
  const dpsiu = (psiFlux(x + eps, y, t) - psiFlux(x - eps, y, t)) / (2 * eps)
  return { x: dpsiv / K_FLUX, y: -dpsiu / K_FLUX }
}

/** Max |∇·v| of a stencil-built flux, probed with a fixed difference `probe`. */
export function maxFluxDivergence(eps: number, probe: number, t = 0.4) {
  let max = 0
  for (let i = 0; i <= 4; i++) {
    for (let j = 0; j <= 4; j++) {
      const x = i * 0.3
      const y = j * 0.3
      const east = fluxFromStencil(x + probe, y, t, eps)
      const west = fluxFromStencil(x - probe, y, t, eps)
      const north = fluxFromStencil(x, y + probe, t, eps)
      const south = fluxFromStencil(x, y - probe, t, eps)
      const div = (east.x - west.x) / (2 * probe) + (north.y - south.y) / (2 * probe)
      max = Math.max(max, Math.abs(div))
    }
  }
  return max
}

/** Fixed pair step. Binary-exact, so frame schedules that sum to the same multiple match bit for bit. */
export const PAIR_DT = 1 / 128

export type PairDiag = {
  t: number
  sepMean: number
  sepMax: number
  alignIdeal: number
  alignRelax: number
  slip: number
}

export function diagnose(
  ideal: Phase[],
  relax: Phase[],
  field: FieldFn,
  t: number,
  box: number | null,
): PairDiag {
  let sum = 0
  let max = 0
  let alignI = 0
  let alignR = 0
  let slip = 0
  const n = ideal.length || 1
  for (let i = 0; i < ideal.length; i++) {
    const dist =
      box === null
        ? Math.hypot(ideal[i].x - relax[i].x, ideal[i].y - relax[i].y)
        : toroidal(ideal[i].x, ideal[i].y, relax[i].x, relax[i].y, box)
    sum += dist
    if (dist > max) max = dist
    const ui = sample(field, ideal[i].x, ideal[i].y, t, box)
    const ur = sample(field, relax[i].x, relax[i].y, t, box)
    alignI += alignment(ideal[i].vx, ideal[i].vy, ui.x, ui.y)
    alignR += alignment(relax[i].vx, relax[i].vy, ur.x, ur.y)
    slip += Math.hypot(relax[i].vx - ur.x, relax[i].vy - ur.y)
  }
  return {
    t,
    sepMean: sum / n,
    sepMax: max,
    alignIdeal: alignI / n,
    alignRelax: alignR / n,
    slip: slip / n,
  }
}

/** How many fixed steps a frame is allowed to complete. The rest stays in the accumulator. */
export function takeSteps(accumulator: number, frameDt: number, dt: number, maxSteps: number) {
  let acc = accumulator + frameDt
  let steps = 0
  const limit = Math.max(0, maxSteps)
  while (steps < limit && acc + 1e-15 >= dt) {
    acc -= dt
    steps += 1
  }
  return { acc, steps }
}

/** Scientific modules keep the frame dt. Reduced motion does not dilate them. */
export function scienceFrameDt(frameDt: number) {
  return frameDt
}

/** The swarm illustration slows when the viewer asks for reduced motion. */
export function visualFrameDt(frameDt: number, reduced: boolean) {
  return reduced ? frameDt * 0.35 : frameDt
}

export type PairClock = {
  acc: number
  time: number
  ideal: Phase[]
  relax: Phase[]
}

export function startClock(start: Phase[]): PairClock {
  return { acc: 0, time: 0, ideal: clonePhases(start), relax: clonePhases(start) }
}

function applyPairStep(clock: PairClock, field: FieldFn, lambda: number, box: number | null, dt: number) {
  const t = clock.time
  for (let i = 0; i < clock.ideal.length; i++) {
    clock.ideal[i] = stepIdeal(field, clock.ideal[i], t, dt, box)
    clock.relax[i] = stepRelax(field, clock.relax[i], t, dt, lambda, box)
  }
  clock.time = t + dt
}

/** Render-time goes in. Completed steps use `dt` only. A zero frame, as in pause, does nothing. */
export function pushClock(
  clock: PairClock,
  frameDt: number,
  field: FieldFn,
  lambda: number,
  box: number | null,
  dt = PAIR_DT,
  maxSteps = 64,
) {
  if (!(frameDt > 0)) return 0
  const taken = takeSteps(clock.acc, frameDt, dt, maxSteps)
  clock.acc = taken.acc
  for (let n = 0; n < taken.steps; n++) applyPairStep(clock, field, lambda, box, dt)
  return taken.steps
}

/** One numerical step. Does not spend the accumulator. */
export function stepClock(clock: PairClock, field: FieldFn, lambda: number, box: number | null, dt = PAIR_DT) {
  applyPairStep(clock, field, lambda, box, dt)
}

export function runSeries(
  field: FieldFn,
  start: Phase[],
  dt: number,
  steps: number,
  lambda: number,
  box: number | null,
  stride = 1,
): PairDiag[] {
  const clock = startClock(start)
  const out: PairDiag[] = [diagnose(clock.ideal, clock.relax, field, 0, box)]
  for (let n = 1; n <= steps; n++) {
    applyPairStep(clock, field, lambda, box, dt)
    if (n % stride === 0) out.push(diagnose(clock.ideal, clock.relax, field, clock.time, box))
  }
  return out
}

/** Spatially varying, divergence-free, open plane. Passive solution is hyperbolicExact. */
export function hyperbolicField(x: number, y: number): Vec {
  return { x: y, y: x }
}

export function hyperbolicExact(x0: number, y0: number, t: number): Vec {
  const c = Math.cosh(t)
  const s = Math.sinh(t)
  return { x: x0 * c + y0 * s, y: x0 * s + y0 * c }
}

/** λ → ∞ limit of the relaxation split: forward Euler on the passive law. */
export function stepEuler(field: FieldFn, state: Phase, t: number, dt: number, box: number | null): Phase {
  const u = sample(field, state.x, state.y, t, box)
  let x = state.x + u.x * dt
  let y = state.y + u.y * dt
  if (box !== null) {
    x = wrap(x, box)
    y = wrap(y, box)
  }
  return { x, y, vx: u.x, vy: u.y }
}

