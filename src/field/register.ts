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
  /** Iris Atlas section id, when the entry cites one. */
  atlas?: string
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
    atlas: "2.4",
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
    atlas: "2.4",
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
    atlas: "3",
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
    atlas: "2.4",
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
    notClaimed: "Not self-consistent. No current, no charge density in Maxwell’s equations, no plasma feedback. The electromagnetic PIC layer is a different module.",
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
  {
    id: "vlasov-poisson",
    title: "Vlasov–Poisson electrons",
    field: "shared",
    klass: "ESTABLISHED",
    equation: "∂f/∂t + v ∂f/∂x − E ∂f/∂v = 0. ∂E/∂x = n_i − n_e. ω_p² = n_0 e²/(ε0 m_e).",
    units: "e = m_e = ε0 = n_0 = 1, so ω_p = 1. Electron q/m = −1. Time is ω_p⁻¹. Box length is 2π in the checks.",
    assumptions: "One dimension, electrostatic, nonrelativistic, no collisions. Ions are a fixed uniform background n_i = 1.",
    validity: "Periodic domain. A cold displacement of amplitude α oscillates at ω_p when kα ≪ 1 and the grid and time step resolve the mode.",
    source: "Electrostatic Vlasov–Poisson model. Birdsall and Langdon, Plasma Physics via Computer Simulation (1991), ch. 2.",
    notClaimed: "Not Maxwell’s equations. Not the vacuum electromagnetic wave. No ion motion, no radiation, no gravity.",
  },
  {
    id: "es-pic",
    title: "Electrostatic PIC",
    field: "shared",
    klass: "SIMULATED",
    equation: "CIC deposit and gather. φ(K) = ρ(K)/K², K = 2 sin(k Δx/2)/Δx. Leapfrog, v at the half-step. ω_p Δt < 2.",
    units: "Live grid 64, Δt = 0.05, at most 4 steps a frame. Macroparticle mass is L/N.",
    assumptions:
      "Periodic three-point Laplacian. Mean ρ is removed so Poisson has a solution. The drawn oscillation uses α = 0.05. The linear check uses 0.01. Momentum-conserving CIC does not make K+W exact.",
    validity:
      "Quiet cold equilibrium keeps E = 0. Continuum Poisson error is second order in Δx. Random loading noise falls about as 1/√N. Over T = 100 the relative energy error of the α = 0.01 oscillation stayed under 2.3×10⁻³. The same run at α = 0.05 reaches 0.170. Gauss remains at roundoff. The scheme is momentum conserving, not energy conserving.",
    source: "Birdsall and Langdon (1991), ch. 2–4, the ES1 cycle. Part 2 for the spatial grid and the finite time step.",
    notClaimed:
      "Not the 1D3V electromagnetic PIC module. That module is separate and does not replace this electrostatic reference. Rings are the same particles in the frozen initial field. Their separation is the missing feedback, not a second species. No imposed clumps.",
  },
  {
    id: "two-stream",
    title: "Cold two-stream",
    field: "shared",
    klass: "ESTABLISHED",
    equation: "1 = (ω_p²/2) [1/(ω−k v0)² + 1/(ω+k v0)²]. γ_max = ω_p/(2√2) at k v0 = ω_p √(3/8).",
    units: "ω_p = 1. The check uses k = 1 and v0 = √(3/8). Seed amplitude 10⁻⁴.",
    assumptions: "Equal cold electron beams, fixed ions, linear regime. The initial shift is the growing eigenmode, including the Doppler term in δv. Not a drawn vortex.",
    validity: "Unstable for |k v0| < ω_p. Growth is compared from the start of the run and again on t = 6 to 16. Saturation is not given an analytical amplitude.",
    source:
      "Cold-fluid dielectric for symmetric counter-streaming electrons. δv = Re[(γ + i k v_s) ξ]. The branches are derived in the module and checked against γ_max = ω_p / (2√2).",
    notClaimed: "Not a scripted instability. Not a warm-beam or relativistic dispersion. Not coupled to the vacuum wave, the electromagnetic PIC layer, or the swarm.",
  },
  {
    id: "maxwell-1d3v",
    title: "Maxwell–Lorentz, one dimension",
    field: "shared",
    klass: "ESTABLISHED",
    equation:
      "∂Ex/∂x = ρ, ∂Ex/∂t = −Jx. ∂Bz/∂t = −∂Ey/∂x, ∂Ey/∂t = −∂Bz/∂x − Jy. Same for Ez, By. m a = q(E + v × B).",
    units: "e = m_e = ε0 = n0 = c = 1, so μ0 = 1 and ω_p = 1. Electron q/m = −1. Bx = 0. Skin depth = 1.",
    assumptions:
      "Nonrelativistic. Fixed ions. No collisions, no gravity, no radiation reaction. Fields vary only with x, so ∇·B = ∂Bx/∂x = 0 by construction.",
    validity: "Cold transverse waves obey ω² = ω_p² + c² k². Below cutoff, ω < ω_p, the wall profile is evanescent.",
    source:
      "Maxwell’s equations and the Lorentz force. Cold-plasma dispersion and cutoff: Chen, F. F., Introduction to Plasma Physics and Controlled Fusion, ch. 4. Vacuum wave: Griffiths, D. J., Introduction to Electrodynamics, ch. 9.",
    notClaimed:
      "Not a two- or three-dimensional field. Not reconnection, turbulence, a jet, or a spiral. Those need more than one spatial dimension.",
  },
  {
    id: "em-pic",
    title: "Electromagnetic PIC",
    field: "shared",
    klass: "SIMULATED",
    equation:
      "Yee faces and nodes. Boris leapfrog. Esirkepov Jx. Wall nodes are half-cells. Production CFL c Δt/Δx ≤ 0.95. ω_p Δt < 2. Ω² = κ² + ω_p² S(k)², S = [sin ξ / ξ]², ξ = k Δx/2, κ = sin(ξ)/(Δx/2).",
    units: "Live step 0.02, at most 4 steps a frame, and one native step from the manual control. Packet grid 128. Plasma grid 64, 8 particles per cell. Cutoff Δx = 0.05.",
    assumptions:
      "Periodic, except the cutoff wall: Ey is driven at one end and zero at the other. Exterior Ex on that wall is taken to be zero in the half-cell Gauss diagnostic. The shape root keeps only the principal CIC zone. The drawn plasma amplitude is 0.02. The linear check uses 10⁻⁴.",
    validity:
      "A vacuum mode stays on the Yee phase. The Nyquist mode at c Δt/Δx = 1 is the stability boundary and is not a production step. Gauss and continuity, including the wall half-cells, stay at roundoff when particles move. The magnetic field does no work. The closed wall residual is Δ(K+W) minus the boundary Poynting.",
    source:
      "Yee, K. S., IEEE Trans. Antennas Propag. 14, 302–307 (1966). Boris, J. P., Proc. Fourth Conf. Numerical Simulation of Plasmas, Naval Research Laboratory, 3–67 (1970). Esirkepov, T. Zh., Comput. Phys. Commun. 135, 144–153 (2001). Birdsall, C. K. and Langdon, A. B., Plasma Physics via Computer Simulation (1991), ch. 4, 8 and 15.",
    notClaimed:
      "Not the electrostatic PIC module and not the prescribed vacuum-wave charges. Not the separate 2D3V electromagnetic PIC. Not an exact energy invariant once the grid and the particle shape are present. Poynting is the discrete face-averaged flux, not a laboratory measurement.",
  },
  {
    id: "maxwell-2d3v",
    title: "Maxwell–Lorentz, two dimensions",
    field: "shared",
    klass: "ESTABLISHED",
    equation:
      "∂Bx/∂t = −∂Ez/∂y, ∂By/∂t = ∂Ez/∂x, ∂Bz/∂t = ∂Ex/∂y − ∂Ey/∂x. ∂Ex/∂t = ∂Bz/∂y − Jx, ∂Ey/∂t = −∂Bz/∂x − Jy, ∂Ez/∂t = ∂By/∂x − ∂Bx/∂y − Jz. ∇·E = ρ. m a = q(E + v × B).",
    units: "e = m_e = ε0 = n0 = c = 1, so μ0 = 1 and ω_p = 1. Electron q/m = −1. Skin depth = 1. Three field components and three velocity components.",
    assumptions:
      "Nonrelativistic. Fixed ions. Periodic in x and y. No collisions, no gravity, no radiation reaction. A third index is not allocated.",
    validity: "Vacuum waves obey ω² = c² (kx² + ky²) in the continuum. The Yee root is Ω² = κx² + κy². Faraday preserves a discrete ∇·B.",
    source:
      "Maxwell’s equations and the Lorentz force. Yee, IEEE Trans. Antennas Propag. 14, 302 (1966). Griffiths, Introduction to Electrodynamics, ch. 7 and 9.",
    notClaimed:
      "Not a general three-dimensional magnetic topology. Not the 1D3V module. Not reconnection, turbulence, a jet, or a spiral.",
  },
  {
    id: "em-pic-2d",
    title: "Electromagnetic PIC, two dimensions",
    field: "shared",
    klass: "SIMULATED",
    equation:
      "Yee locations: Ex, By at (i+½, j); Ey, Bx at (i, j+½); Ez, ρ at (i, j); Bz at (i+½, j+½). Esirkepov Jx, Jy. Boris. CFL c Δt sqrt(1/Δx² + 1/Δy²) ≤ 1.",
    units: "Live grid 32×16, Δt = 0.04, at most 2 steps a frame. Macroparticle mass is area/N. The drawn filament seed is 0.02. The linear check uses 10⁻⁵.",
    assumptions:
      "Periodic. Mean charge of a random load is not removed, so Gauss on that load equals the deposited ρ and is preserved rather than projected away. Gyro runs do not deposit current.",
    validity:
      "Axial and oblique vacuum modes stay on the Yee phase. Continuum phase error is second order. A cold transverse wave sits nearer the CIC shape root than the fluid Yee root. Uniform B rotates a test electron at second order. A longitudinal oscillation exchanges kinetic and field energy. Loading noise falls about as 1/√N.",
    source:
      "Yee (1966). Boris (1970). Esirkepov, Comput. Phys. Commun. 135, 144 (2001). Birdsall and Langdon (1991), ch. 15.",
    notClaimed:
      "Not the 1D3V electromagnetic PIC and not the electrostatic PIC. Not an exact energy invariant. Two dimensions do not resolve three-dimensional magnetic topology. The color scale is the frame maximum.",
  },
  {
    id: "filamentation",
    title: "Cold filamentation",
    field: "shared",
    klass: "ESTABLISHED",
    equation:
      "ω⁴ − (ω_p² + c² k²) ω² − ω_p² k² v0² = 0. γ² = [sqrt((ω_p² + c² k²)² + 4 ω_p² k² v0²) − (ω_p² + c² k²)] / 2. Small v0: γ = |k| v0 / sqrt(ω_p² + c² k²).",
    units: "ω_p = c = 1. Two cold beams, density 1/2 each, vz = ±v0. Wave vector along x. Unstable fields By and Ez.",
    assumptions:
      "Nonrelativistic cold fluid. Equal counter-streaming beams. Fixed ions. Linear regime. The same quartic also has an oscillating root near sqrt(ω_p² + c² k²).",
    validity: "At k = 1 and v0 = 0.15 the growing root is 0.105771. The small-v0 formula at v0 = 0.05 is 0.035355 against the full root 0.035344. v0 = 0 is stable.",
    source:
      "Derived from the cold Maxwell fluid in the 2D module. Nonrelativistic symmetric-beam limit consistent with Akhiezer et al., Plasma Electrodynamics (1975), and Bret, Gremillet, and Dieckmann, Phys. Plasmas 17, 120501 (2010).",
    notClaimed:
      "Not a relativistic Weibel mode and not a three-dimensional magnetic filament. Not a scripted vortex. The early magnetic amplitude is not a pure exponential, because the seed also excites the oscillating root.",
  },
  {
    id: "filament-pic",
    title: "Filamentation PIC",
    field: "shared",
    klass: "SIMULATED",
    equation: "The 2D3V PIC advance, seeded with the linear By–Ez eigenmode of the cold beams.",
    units: "Check: v0 = 0.15, k = 1, seed 10⁻⁵, Δt = 0.04, ny = 4, 4 particles per cell, fit of |By cosine| from t = 32 to 46.",
    assumptions:
      "Co-located beams on a uniform lattice, so ρ = 0 and the mean Jz = 0 at t = 0. The fit uses the signed cosine, not the rectified mode amplitude.",
    validity:
      "At 16, 32, and 48 cells the fitted rates are 0.106665, 0.107309, and 0.107404, each within 2% of 0.105771. A tenfold seed does not change the rate. v0 = 0 does not grow. The rate does not fall monotonically with the grid, so no grid order is claimed.",
    source: "Same advance as the 2D electromagnetic PIC. The comparison root is the cold-fluid quartic above.",
    notClaimed:
      "Not a saturation law. A position jitter of 0.015, with no magnetic seed, reached |By| = 1.688×10⁻³ by t = 48, above the grown 10⁻⁵ seed, and left a Gauss residual of 0.0256 because E was not projected. A jitter of 0.001 reached |By| = 6.84×10⁻⁵, still under that grown seed, with a Gauss residual of 1.71×10⁻³. Stripes in the view are the seeded mode, not an imposed filament.",
  },
]

export function entriesFor(field: FieldId) {
  return REGISTER.filter((entry) => entry.field === field || entry.field === "shared")
}
