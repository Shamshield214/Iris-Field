/** 1D periodic wave. Not coupled to the particle fields.
 *  ∂²φ/∂t² = c² ∂²φ/∂x² on [0, 2π).
 *  The drawn and tested mode is the sum of two traveling waves:
 *  ½ cos(kx − ωt) + ½ cos(kx + ωt) = cos(kx) cos(ωt), ω = c k.
 */

export const WAVE_C = 1
export const WAVE_K = 1
export const WAVE_N = 64
export const WAVE_LENGTH = Math.PI * 2

export type WaveState = {
  phi: Float64Array
  vel: Float64Array
  acc: Float64Array
  acc2: Float64Array
  t: number
}

export function waveDx(count = WAVE_N) {
  return WAVE_LENGTH / count
}

export function waveDt(count = WAVE_N, cfl = 0.25) {
  return (cfl * waveDx(count)) / WAVE_C
}

export function interference(x: number, t: number, k = WAVE_K, c = WAVE_C) {
  const w = c * k
  return 0.5 * Math.cos(k * x - w * t) + 0.5 * Math.cos(k * x + w * t)
}

export function standing(x: number, t: number, k = WAVE_K, c = WAVE_C) {
  return Math.cos(k * x) * Math.cos(c * k * t)
}

export function createStandingWave(count = WAVE_N): WaveState {
  const phi = new Float64Array(count)
  const vel = new Float64Array(count)
  for (let i = 0; i < count; i++) phi[i] = Math.cos((WAVE_LENGTH * i) / count)
  return {
    phi,
    vel,
    acc: new Float64Array(count),
    acc2: new Float64Array(count),
    t: 0,
  }
}

function accel(phi: Float64Array, into: Float64Array, c: number, dx: number) {
  const n = phi.length
  const scale = (c * c) / (dx * dx)
  for (let i = 0; i < n; i++) {
    const left = phi[(i - 1 + n) % n]
    const right = phi[(i + 1) % n]
    into[i] = scale * (left - 2 * phi[i] + right)
  }
}

/** Velocity Verlet. Second order on a smooth periodic mode when CFL is respected. */
export function stepWave(state: WaveState, dt: number, c = WAVE_C) {
  const { phi, vel, acc, acc2 } = state
  const dx = waveDx(phi.length)
  accel(phi, acc, c, dx)
  for (let i = 0; i < phi.length; i++) {
    phi[i] = phi[i] + dt * vel[i] + 0.5 * dt * dt * acc[i]
  }
  accel(phi, acc2, c, dx)
  for (let i = 0; i < phi.length; i++) {
    vel[i] = vel[i] + 0.5 * dt * (acc[i] + acc2[i])
  }
  state.t += dt
}

export function waveError(state: WaveState, c = WAVE_C, k = WAVE_K) {
  const n = state.phi.length
  let sum = 0
  for (let i = 0; i < n; i++) {
    const x = (WAVE_LENGTH * i) / n
    const d = state.phi[i] - standing(x, state.t, k, c)
    sum += d * d
  }
  return Math.sqrt(sum / n)
}

/** Steady amplitude of ÿ + 2 ζ ω0 ẏ + ω0² y = A cos(ω t). */
export function resonanceAmplitude(omega0: number, zeta: number, omega: number, drive: number) {
  const detune = omega0 * omega0 - omega * omega
  const damp = 2 * zeta * omega0 * omega
  return drive / Math.sqrt(detune * detune + damp * damp)
}

export function stepOscillator(
  y: number,
  v: number,
  t: number,
  dt: number,
  omega0: number,
  zeta: number,
  omega: number,
  drive: number,
) {
  const force = (yy: number, vv: number, tt: number) => {
    const a = drive * Math.cos(omega * tt) - 2 * zeta * omega0 * vv - omega0 * omega0 * yy
    return [vv, a] as const
  }
  const k1 = force(y, v, t)
  const k2 = force(y + (dt * k1[0]) / 2, v + (dt * k1[1]) / 2, t + dt / 2)
  const k3 = force(y + (dt * k2[0]) / 2, v + (dt * k2[1]) / 2, t + dt / 2)
  const k4 = force(y + dt * k3[0], v + dt * k3[1], t + dt)
  return {
    y: y + (dt * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0])) / 6,
    v: v + (dt * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])) / 6,
  }
}
