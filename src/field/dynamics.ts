/** One magnetic subcycle used by the canvas.
 *  Symmetric electric kicks around an exact rotation by −ω h.
 *  Screen units. Not an SI Boris push and not a plasma closure.
 */
export function lorentzPush(
  vx: number,
  vy: number,
  Ex: number,
  Ey: number,
  omega: number,
  dt: number,
) {
  let sub = 1
  const mag = Math.abs(omega) * dt
  if (mag > 0.4) sub = Math.ceil(mag / 0.4)
  const h = dt / sub
  for (let s = 0; s < sub; s++) {
    vx += Ex * h * 0.5
    vy += Ey * h * 0.5
    const th = -omega * h
    const c = Math.cos(th)
    const sn = Math.sin(th)
    const nvx = c * vx - sn * vy
    const nvy = sn * vx + c * vy
    vx = nvx + Ex * h * 0.5
    vy = nvy + Ey * h * 0.5
  }
  return { vx, vy }
}

/** Exact step of ż = v − z/τ with v frozen, then
 *  v̇ = relax (F − v) − (γ/τ) z
 *  using the updated z. Linear reduction, atlas §3. Not a specified Mori inner product.
 */
export function memoryStep(
  vx: number,
  vy: number,
  mx: number,
  my: number,
  fx: number,
  fy: number,
  dt: number,
  tau = 0.62,
  gamma = 1.45,
  relax = 1.65,
) {
  const damp = Math.exp(-dt / tau)
  const nzx = damp * mx + (1 - damp) * vx
  const nzy = damp * my + (1 - damp) * vy
  return {
    mx: nzx,
    my: nzy,
    vx: vx + (relax * (fx - vx) - (gamma / tau) * nzx) * dt,
    vy: vy + (relax * (fy - vy) - (gamma / tau) * nzy) * dt,
  }
}
