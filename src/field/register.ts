import type { FieldId } from "@/field/types"

/** Sentinel classes. A feature stays in the class its derivation actually earned. */
export type ScienceClass = "ESTABLISHED" | "DERIVED" | "SIMULATED" | "HYPOTHETICAL" | "ARTISTIC"

export type RegisterEntry = {
  id: string
  title: string
  field: FieldId | "shared"
  klass: ScienceClass
  equation: string
  units: string
  assumptions: string
  validity: string
  source: string
  notClaimed: string
}

export const REGISTER: RegisterEntry[] = [
  {
    id: "flux-field",
    title: "Flux vector field",
    field: "flux",
    klass: "DERIVED",
    equation: "B = (∂ψ/∂y, −∂ψ/∂x) / k    so ∇·B = 0",
    units: "Screen coordinates. ψ is dimensionless. k = 1.25π.",
    assumptions:
      "ψ is a chosen smooth function of the screen and a slow phase. Derivatives use a fixed central stencil of 2×10⁻³.",
    validity: "Any 2D domain where that stencil resolves ψ. Not a solution of the induction equation.",
    source: "Ideal MHD constraint ∇·B = 0, Iris Atlas §2.4. The constraint is established. This ψ is not.",
    notClaimed: "Not a magnetic field in tesla. Not frozen-in field lines. Not helicity.",
  },
  {
    id: "flux-tracers",
    title: "Flux tracers",
    field: "flux",
    klass: "SIMULATED",
    equation: "v ← v + (1 − e^{−3.3 Δt}) (s B + kick − v)",
    units: "Pixels per second. s = 0.2 × min(width, height) × force.",
    assumptions: "Periodic screen. Velocity capped. Pointer kick is added inside the target, not in B.",
    validity: "Kinematic illustration. Relaxation is not advection along B.",
    source: "Numerical choice in the baseline canvas. No atlas equation specifies this relaxation rate.",
    notClaimed: "Not ideal MHD. Not energy or momentum conservation.",
  },
  {
    id: "lorentz-field",
    title: "Lorentz fields",
    field: "lorentz",
    klass: "DERIVED",
    equation: "∇×E = 0 in the plane. Bz is a prescribed scalar. a = (q/m)(E + v×B)",
    units: "E and Bz are dimensionless screen fields. q = ±1.",
    assumptions: "E is built so ∂Ey/∂u = ∂Ex/∂v. Bz is not obtained from a current.",
    validity: "2D electrostatic identity plus an imposed out-of-plane B. One sample of E and Bz per frame.",
    source: "Lorentz force is established. This E and Bz are illustrations, Atlas §2.4 only for the magnetic constraint that is not solved here.",
    notClaimed: "Not Maxwell’s equations. Not a plasma. Not SI cyclotron motion.",
  },
  {
    id: "lorentz-push",
    title: "Lorentz push",
    field: "lorentz",
    klass: "SIMULATED",
    equation: "Half electric kick, rotate by −ω h, half electric kick. h = Δt / n, n so |ω|h ≤ 0.4.",
    units: "ω = q Bz (2.2 + 5.8 × force), per second on the screen.",
    assumptions: "E and ω frozen across substeps. Speed cap and pointer grab applied after the push.",
    validity: "Exact rotation preserves |v| when E = 0 and the cap is inactive. Electric impulse is E Δt when ω = 0.",
    source: "Uniform-B rotation form of the Boris push. Coefficients are a visual scale, not q/m.",
    notClaimed: "Not a measured gyroradius. Pointer grab is not part of the Lorentz force.",
  },
  {
    id: "shear-field",
    title: "Shear flow",
    field: "shear",
    klass: "DERIVED",
    equation: "∇·v = 0. v = periodic shear + a Taylor–Green cell.",
    units: "Dimensionless, then scaled like the flux tracers.",
    assumptions: "Analytic stream function. Incompressible by construction. No pressure solve.",
    validity: "Kinematic 2D flow. The 0.9, 0.28 and 0.62 amplitudes are chosen, not fitted.",
    source: "Divergence-free kinematics used as an illustration of Mission 03 style flows. Not a Navier–Stokes integration.",
    notClaimed: "Not turbulence. Not a Reynolds number. Structures are in the formula, not emerged from a solve.",
  },
  {
    id: "memory",
    title: "Memory kernel",
    field: "memory",
    klass: "DERIVED",
    equation: "ż = v − z/τ,   v̇ = 1.65 (F − v) − (γ/τ) z. τ = 0.62 s, γ = 1.45.",
    units: "z has the units of v (pixels per second). τ is seconds of simulation time.",
    assumptions:
      "v is frozen over the step, so z updates by the exact exponential. F is the flux field plus the pointer, not a projected generator.",
    validity: "Linear constant-coefficient reduction, Atlas §3. Holds while τ and γ stay constant.",
    source: "Exact variation-of-constants kernel for ż = −z/τ + v. Atlas §3. Mori–Zwanzig is cited there only under a specified inner product, which this screen does not have.",
    notClaimed: "Not a microscopic derivation. Not information in bits. Not a force of nature named memory.",
  },
  {
    id: "diagnostics",
    title: "On-screen diagnostics",
    field: "shared",
    klass: "SIMULATED",
    equation: "Speed = mean |v| / L. Circ = mean [(x−cx) vy − (y−cy) vx] / (L² × 0.08). Scalar = mean |sample|.",
    units: "L = min(width, height) in pixels. Dimensionless ratios.",
    assumptions: "Averages over the particles currently alive. Circ is about the screen center.",
    validity: "Changes when the field, force, or pointer changes. Not a lab instrument.",
    source: "Defined in the baseline canvas.",
    notClaimed: "Circ is not ∮ v·dl and not magnetic helicity.",
  },
  {
    id: "trails",
    title: "Trails",
    field: "shared",
    klass: "ARTISTIC",
    equation: "Canvas fade. Older positions are paint, not state.",
    units: "Opacity per frame.",
    assumptions: "The fade does not enter the integrator.",
    validity: "A historical record of where particles were drawn.",
    source: "Display choice.",
    notClaimed: "Not an additional force. Not a worldline in spacetime.",
  },
  {
    id: "links",
    title: "Links",
    field: "shared",
    klass: "ARTISTIC",
    equation: "Nearest neighbor scored by |Δr × v| / (|Δr| |v|). Color is the sign of that cross product.",
    units: "Pixels.",
    assumptions: "Drawn after the step. They do not change velocity.",
    validity: "A picture of local sense of rotation between neighbors.",
    source: "Display choice. Atlas §2.4: helicity is not this score.",
    notClaimed: "Not magnetic helicity. Not a bond. Not a measured correlation.",
  },
  {
    id: "pointer",
    title: "Pointer, color, sparks",
    field: "shared",
    klass: "ARTISTIC",
    equation: "Stir, pull, or push added as a kick. Hue tracks the scalar and a drift. Sparks and rings are paint.",
    units: "Pixels and degrees of hue.",
    assumptions: "The kick is outside every governing equation above.",
    validity: "Interaction for the hand. Turn force down to watch the field with a smaller kick.",
    source: "Display and interaction choices.",
    notClaimed: "Not gravity, charge, or a laboratory actuator.",
  },
]

export function entriesFor(field: FieldId) {
  return REGISTER.filter((entry) => entry.field === field || entry.field === "shared")
}
