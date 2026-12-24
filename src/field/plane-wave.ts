/** Prescribed vacuum plane wave and a nonrelativistic Boris push.
 *  The particles do not source the fields.
 *
 *  m a = q (E + v × B).  c = 1, so B = k̂ × E and ω = k.
 *  Nonrelativistic window: a0 = |q| E0 / (m ω c) << 1.
 *
 *  Boris: J. P. Boris, Proc. 4th Conf. Num. Sim. Plasmas (1970),
 *  in the form used by Birdsall and Langdon, Plasma Physics via Computer Simulation, ch. 4.
 *  Leapfrog: v is at the half-step, x is at the integer step. E and B are sampled at x and the integer time.
 */

export const LIGHT = 1
export const PLANE_OMEGA = 1
export const CHARGE_DT = 1 / 32
export const CHARGE_E0 = 0.02

export type Charge = {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  q: number
  m: number
}

export type Field3 = { x: number; y: number; z: number }

export function kinetic(p: Charge) {
  return 0.5 * p.m * (p.vx * p.vx + p.vy * p.vy + p.vz * p.vz)
}

/** E = E0 cos(kx − ωt) ŷ, B = (E0/c) cos(kx − ωt) ẑ, k = ω/c. */
export function planeWave(x: number, t: number, amplitude: number, omega = PLANE_OMEGA) {
  const k = omega / LIGHT
  const phase = k * x - omega * t
  const wave = Math.cos(phase)
  return {
    phase,
    e: { x: 0, y: amplitude * wave, z: 0 } as Field3,
    b: { x: 0, y: 0, z: (amplitude / LIGHT) * wave } as Field3,
  }
}

export function boris(p: Charge, e: Field3, b: Field3, dt: number): Charge {
  const qm = p.q / p.m
  const half = dt * 0.5
  let vx = p.vx + qm * e.x * half
  let vy = p.vy + qm * e.y * half
  let vz = p.vz + qm * e.z * half
  const tx = qm * b.x * half
  const ty = qm * b.y * half
  const tz = qm * b.z * half
  const t2 = tx * tx + ty * ty + tz * tz
  const vpx = vx + (vy * tz - vz * ty)
  const vpy = vy + (vz * tx - vx * tz)
  const vpz = vz + (vx * ty - vy * tx)
  const s = 2 / (1 + t2)
  const nx = vx + (vpy * tz - vpz * ty) * s
  const ny = vy + (vpz * tx - vpx * tz) * s
  const nz = vz + (vpx * ty - vpy * tx) * s
  vx = nx + qm * e.x * half
  vy = ny + qm * e.y * half
  vz = nz + qm * e.z * half
  return {
    x: p.x + vx * dt,
    y: p.y + vy * dt,
    z: p.z + vz * dt,
    vx,
    vy,
    vz,
    q: p.q,
    m: p.m,
  }
}

/** Electric work of one full step, using the velocity average. Magnetic rotation does no work. */
export function electricWork(before: Charge, after: Charge, e: Field3, dt: number) {
  return (
    before.q *
    ((before.vx + after.vx) * e.x + (before.vy + after.vy) * e.y + (before.vz + after.vz) * e.z) *
    0.5 *
    dt
  )
}

export function gyroExact(vPerp: number, omega: number, t: number) {
  return {
    x: (vPerp / omega) * Math.sin(omega * t),
    y: (vPerp / omega) * (Math.cos(omega * t) - 1),
    vx: vPerp * Math.cos(omega * t),
    vy: -vPerp * Math.sin(omega * t),
  }
}

/** E = E x̂, B = B ẑ. Drift is E×B/B² and does not depend on q or m. */
export function driftVelocity(electric: number, magnetic: number): Field3 {
  return { x: 0, y: -electric / magnetic, z: 0 }
}

export function quiverVelocity(amplitude: number, t: number, omega = PLANE_OMEGA) {
  return (amplitude / omega) * Math.sin(omega * t)
}
