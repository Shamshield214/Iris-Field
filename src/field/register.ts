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
  {
    id: "passive",
    title: "Passive tracer",
    field: "shared",
    klass: "DERIVED",
    equation: "dx/dt = u(x, t). Heun step. u is the flux or shear field on its own period.",
    units: "The field’s own coordinates. Flux period 1.6. Shear period 2/1.35.",
    assumptions:
      "Same initial positions and the same u as the relaxation twin. Velocity is not an extra state: after each step it is set to u. No pointer and no speed cap.",
    validity: "A definition of a passive tracer in a prescribed velocity. Heun is order 2 on the steady rotation test. Not defined for Lorentz or memory.",
    source: "Kinematic definition. The velocity u is the same DERIVED field already on the canvas.",
    notClaimed: "Not an inertial particle. Not a new force. The live frame step is not the fixed-step benchmark.",
  },
  {
    id: "relax-pair",
    title: "Relaxation twin",
    field: "shared",
    klass: "SIMULATED",
    equation: "dv/dt = λ (u − v), dx/dt = v. λ = 3.3 (flux) or 2.5 (shear). Canvas split: exact exponential in v with u frozen, then x += v Δt.",
    units: "Same box and clock as the passive tracer. v starts equal to u.",
    assumptions: "Only the evolution rule changes. The periodic box is the period of u, not the pixel screen.",
    validity:
      "On a uniform field with v(0) = u the twin does not separate. From rest on a uniform field the position error is first order. On the time-dependent flux field the paths separate.",
    source: "This is the baseline flux and shear update, without the pixel scale, cap, or pointer.",
    notClaimed: "λ is not a measured inertial time. Not Newtonian mass. Not coupled to the passive tracer.",
  },
  {
    id: "wave",
    title: "Wave string",
    field: "shared",
    klass: "DERIVED",
    equation: "∂²φ/∂t² = c² ∂²φ/∂x². φ = ½ cos(kx−ωt) + ½ cos(kx+ωt), ω = ck. Resonance amplitude A / sqrt((ω0²−ω²)² + (2ζω0ω)²).",
    units: "Periodic interval [0, 2π). c = 1, k = 1. Oscillator ζ = 0.05, ω0 = 1, A = 1 in the check.",
    assumptions: "The string is a separate state. Verlet on the grid. The resonance check is a driven oscillator, not the string.",
    validity: "Shown only when the Wave layer is on. It does not change particle velocity.",
    source: "Classical wave equation and the steady driven damped oscillator.",
    notClaimed: "Not a particle force. Not the vacuum plane wave. Not coupled to flux, shear, Lorentz, memory, or the charge layer.",
  },
  {
    id: "lorentz-law",
    title: "Lorentz force",
    field: "shared",
    klass: "ESTABLISHED",
    equation: "m a = q (E + v × B). dK/dt = q v · E. The magnetic field does no work.",
    units: "c = 1, ω = 1, m = 1. Velocity is in units of c. a0 = |q| E0 / (m ω c).",
    assumptions: "Nonrelativistic. No radiation reaction. No gravity.",
    validity: "Used only for the charge layer. a0 = 0.02 in the view and in the weak-wave check.",
    source: "The nonrelativistic Lorentz force. Jackson, Classical Electrodynamics; Griffiths, Introduction to Electrodynamics.",
    notClaimed: "Not the old screen Lorentz illustration. Not relativistic. Not a plasma.",
  },
  {
    id: "plane-wave-field",
    title: "Vacuum plane wave",
    field: "shared",
    klass: "ESTABLISHED",
    equation: "E = E0 cos(kx − ωt) ŷ, B = (E0/c) cos(kx − ωt) ẑ, k = ω/c.",
    units: "E0 = 0.02, c = 1, ω = 1, so a0 = 0.02.",
    assumptions: "Prescribed. The particles sample it and do not change it. ∇·E = 0 and ∇·B = 0. Faraday and Ampere hold for this wave.",
    validity: "Vacuum, monochromatic, linear polarization, propagation along x.",
    source: "Vacuum plane-wave relations. Griffiths, Introduction to Electrodynamics, ch. 9.",
    notClaimed: "Not self-consistent. No current, no charge density in Maxwell’s equations, no plasma feedback.",
  },
  {
    id: "boris",
    title: "Boris push",
    field: "shared",
    klass: "SIMULATED",
    equation: "Half electric kick, magnetic rotation with t = (q/m) B Δt/2 and s = 2t/(1+t²), half electric kick. Then x += v Δt.",
    units: "Leapfrog. v is at the half-step. The live step is 1/32.",
    assumptions: "E and B frozen at the integer time and at the start of the step. Second-order start v(−Δt/2) = v(0) − a(0) Δt/2.",
    validity: "Speed is conserved in a uniform magnetic field. Uniform E is a parabola. Constant E×B drift does not depend on q or m.",
    source: "J. P. Boris, Proc. 4th Conf. Num. Sim. Plasmas (1970). Birdsall and Langdon, Plasma Physics via Computer Simulation, ch. 4.",
    notClaimed: "Not a new force. The rotation coefficients are the Boris t and s, not a free coupling.",
  },
]

export function entriesFor(field: FieldId) {
  return REGISTER.filter((entry) => entry.field === field || entry.field === "shared")
}
