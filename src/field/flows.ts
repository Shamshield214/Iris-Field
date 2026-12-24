/** Analytic fields drawn from the Iris atlas.
 *  Flux: B = (∂ψ/∂y, −∂ψ/∂x) so ∇·B = 0 (ideal MHD, §2.4).
 *  Shear: periodic shear + Taylor–Green, also divergence-free (Mission 03 kinematic flow).
 *  Lorentz: E = −∇φ and an out-of-plane Bz for a = (q/m)(E + v × B).
 *  Memory uses the flux force with an exponential kernel (exact linear Mori–Zwanzig reduction).
 *  These are illustrations, not a certified MHD integration.
 */

export type Sample = { x: number; y: number; scalar: number }

const K_FLUX = Math.PI * 1.25
const K_SHEAR = Math.PI * 1.35
const K_LOR = Math.PI * 1.15

export function psiFlux(u: number, v: number, t: number) {
  const p = t * 0.15
  return (
    Math.sin(K_FLUX * u) * Math.sin(K_FLUX * v + p) +
    0.62 * Math.sin(2 * K_FLUX * u + p) * Math.cos(K_FLUX * v) +
    0.38 * Math.cos(K_FLUX * u) * Math.sin(2 * K_FLUX * v - p)
  )
}

export function fluxFlow(u: number, v: number, t: number, out: Sample) {
  const e = 2e-3
  const dpsiv = (psiFlux(u, v + e, t) - psiFlux(u, v - e, t)) / (2 * e)
  const dpsiu = (psiFlux(u + e, v, t) - psiFlux(u - e, v, t)) / (2 * e)
  out.x = dpsiv / K_FLUX
  out.y = -dpsiu / K_FLUX
  out.scalar = psiFlux(u, v, t)
  return out
}

export function shearFlow(u: number, v: number, t: number, out: Sample) {
  const p = t * 0.12
  const ph = p * 0.4
  const vx =
    0.9 * Math.sin(K_SHEAR * v + p) +
    0.62 * Math.sin(K_SHEAR * u + ph) * Math.cos(K_SHEAR * v)
  const vy =
    0.28 * Math.sin(2 * K_SHEAR * u - p * 0.7) -
    0.62 * Math.cos(K_SHEAR * u + ph) * Math.sin(K_SHEAR * v)
  const psi =
    (-0.9 / K_SHEAR) * Math.cos(K_SHEAR * v + p) +
    (0.28 / (2 * K_SHEAR)) * Math.cos(2 * K_SHEAR * u - p * 0.7) +
    (0.62 / K_SHEAR) * Math.sin(K_SHEAR * u + ph) * Math.sin(K_SHEAR * v)
  out.x = vx
  out.y = vy
  out.scalar = psi * K_SHEAR
  return out
}

/** E in out.x/out.y (normalized), Bz in out.scalar. E is a gradient field. */
export function lorentzField(u: number, v: number, t: number, out: Sample) {
  const p = t * 0.18
  out.scalar =
    0.9 * Math.sin(K_LOR * u + p) * Math.cos(K_LOR * v) +
    0.55 * Math.cos(2 * K_LOR * u) * Math.sin(K_LOR * v - p * 0.6) +
    0.4
  out.x = -0.5 * Math.cos(K_LOR * u) * Math.sin(K_LOR * v + p * 0.35)
  out.y = -0.5 * Math.sin(K_LOR * u) * Math.cos(K_LOR * v + p * 0.35)
  return out
}
