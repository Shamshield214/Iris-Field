# Changelog

## 1.6.0 — 1D3V electromagnetic particle-in-cell

The swarm, the tracer pair, the string, the prescribed charges, and the electrostatic PIC are unchanged. The electromagnetic layer is a separate clock and a separate state.

One spatial coordinate and three velocity components. Normalization is the electrostatic one plus c = 1, so ε0 = μ0 = n0 = ω_p = 1 and the electron q/m is −1. Bx is identically zero: in one dimension ∇·B = ∂Bx/∂x, and there is nothing here that can form a current sheet, a jet, or a spiral. The advance is Yee’s staggered grid, Boris for the particles, and Esirkepov’s charge-conserving deposit for Jx. The live step is 0.02, with at most 4 steps a frame. The CFL condition is c Δt/Δx ≤ 1. The plasma condition is ω_p Δt < 2.

Executed `node --experimental-strip-types --test` on the seven field files: 54 passed, 0 failed. The new file is `src/field/em-pic.test.ts`. The previous 42 checks still pass.

Measured:

- Vacuum mode, 64 cells, Δt = 0.02, one Yee period. Phase error 4.62×10⁻¹⁴. Amplitude held at 0.02. Gauss residual 0.
- Same wave against the continuum root ω = c k, CFL 0.4, T = 1. Phase error 5.091×10⁻³, 1.378×10⁻³, 3.312×10⁻⁴, 8.445×10⁻⁵ at 16, 32, 64, 128 cells. Order 2.057.
- Nyquist mode. At c Δt/Δx = 0.5 the amplitude ratio after 80 steps is 1. At 1.2, after 40 steps, it has grown by 5.90×10²¹.
- Right-going packet, σ = 0.55, Δt = 0.01, T = 1. Energy centroid moves 0.9995 against c T = 1.
- Cold transverse plasma, k = 1, amplitude 10⁻⁴, 64 cells, 4 particles per cell. Measured ω at Δt = 0.04, 0.02, 0.01: 1.413532, 1.413391, 1.413356. The Yee-fluid roots are 1.414118, 1.413977, 1.413941. The gap to that root at Δt = 0.01 is 5.85×10⁻⁴ and does not fall with Δt. It is the CIC shape. Continuum gaps on grids 16, 32, 64, 128 at Δt = 0.01: 1.383×10⁻², 3.462×10⁻³, 8.576×10⁻⁴, 2.056×10⁻⁴. Order 2.013. Gauss residual under 4×10⁻¹⁶. Continuity under 5×10⁻¹⁴.
- Particle number. Quiet frequencies at 4 and 16 particles per cell differ by 6.7×10⁻⁵. Random-load rms ρ falls by 1.990 when the count is multiplied by 4. √4 = 2.
- Uniform beam, v0 = 0.05. Ex stays on v0 sin(ω t) to 1.2×10⁻¹⁴. Electric work matches the half-step kinetic energy to 8.3×10⁻¹⁶. Gauss under 2×10⁻¹⁵. Continuity under 4×10⁻¹⁴. The integer-time energy drifts by a relative 1.00×10⁻⁴ over T = 20. That account is not an exact invariant.
- Longitudinal displacement, α = 0.01. Gauss 4.6×10⁻¹⁶, continuity 2.2×10⁻¹⁴, work gap 2.8×10⁻¹⁸. Field and kinetic peaks are both 1.57×10⁻⁴. Relative energy error at T = 12 is 1.59×10⁻⁴.
- Prepared cutoff wall. Profile error, scaled by the drive, at Δx = 0.1, 0.05, 0.025: 5.11×10⁻⁴, 1.05×10⁻⁴, 2.36×10⁻⁵ for ω = 0.5. The ω = 2 profile at Δx = 0.025 has error 3.49×10⁻⁴.
- Driven wall, rest at t = 0, L = 12, then the peak over the following period. At x = 1 and ω = 0.5 the peak is 8.75×10⁻⁴ against the steady value 8.41×10⁻⁴. At ω = 2 the peak at x = 2 is 2.09×10⁻³, the size of the drive, not the skin. The wall replaces Ey, so the displayed |ΔU| on that run is not a closed-system residual.
- Periodic vacuum wave, amplitude 0.03. Domain-mean Poynting 4.497×10⁻⁴ against A²/2 = 4.500×10⁻⁴. Field energy density 4.500×10⁻⁴. Drift after T = 0.6 is 6×10⁻¹⁶.

Not in this release: a second spatial dimension, ion motion, a guide field, a relativistic push, collisions, gravity, and any coupling into the electrostatic PIC or the prescribed wave.

## 1.5.0 — electrostatic particle-in-cell

The swarm, the tracer pair, the string, and the vacuum-wave charges are unchanged. PIC is a separate Laboratory layer.

Electrons and a fixed ion background on a periodic line. Normalization: e = m_e = ε0 = n_0 = 1, so ω_p = 1 and the electron q/m = −1. Poisson is ∂E/∂x = n_i − n_e. The push is leapfrog. Deposit and gather are cloud-in-cell. The field solve is the three-point Laplacian, K = 2 sin(k Δx/2)/Δx, by FFT. Mean charge is removed so the periodic problem has a solution. Dots advance in the updated field. Rings advance in the field frozen at t = 0. That is the feedback comparison. It is not a second species, and it is not Maxwell.

Executed `node --experimental-strip-types --test` on the six field files: 42 passed, 0 failed. The new file is `src/field/pic.test.ts`. The previous 29 checks still pass.

Measured:

- Continuum Poisson, ρ = cos(x) on a 2π box. Node-centered E against sin(x)/x. Errors 1.288×10⁻², 3.215×10⁻³, 8.033×10⁻⁴, 2.008×10⁻⁴ at 16, 32, 64, 128 cells. Order 2.001. The three-point Gauss residual stays under 10⁻¹⁰.
- Quiet cold equilibrium, 32 cells, 8 particles per cell, T = 5. Positions move by at most 4×10⁻¹⁶. |E| max 6×10⁻¹⁷. Gauss residual 4×10⁻³¹. Neutrality 7×10⁻¹⁸.
- Drifting neutral beam, v = 0.3, T = 1.6. Position and velocity error under 10⁻¹⁴. |E| under 4×10⁻¹⁵.
- Uniform acceleration leapfrog matches ½ a T². A pure harmonic oscillator at Δt = 0.1 has frequency 1.000417 against the leapfrog formula (2/Δt) arcsin(ω Δt/2).
- Cold plasma oscillation, displacement 0.01, one mode in the box. Initial |E| mode 0.009996. With 128 cells and Δt = 0.02 the frequency is 0.999717. Neutrality stays under 10⁻¹⁷ and the Gauss residual under 10⁻¹³.
- Same run, Δt = 0.2, 0.1, 0.05, 0.025. Measured frequencies 1.001367, 1.000117, 0.999804, 0.999726. Each sits within 6×10⁻⁴ of the leapfrog frequency of ω_p = 1. The leftover is the grid, not a failure of the time step. Refining Δt alone does not send the error to zero while the grid is held fixed.
- Grid at Δt = 0.02. Frequency error against 1: 1.919×10⁻², 4.794×10⁻³, 1.183×10⁻³, 2.833×10⁻⁴ at 16, 32, 64, 128 cells. Order 2.018.
- Particle count at 64 cells, Δt = 0.05. Frequency at 4 and at 32 particles per cell differs by 3.6×10⁻⁶. Random loading, four seeds: rms ρ is 0.276 at 8 per cell and 0.149 at 32 per cell, ratio 1.86 against √4 = 2. The quiet start is 2×10⁻¹⁶.
- Energy of the α = 0.01 oscillation, 64 cells, Δt = 0.05, T = 100. Initial U = 1.570×10⁻⁴. Largest relative |ΔU| is 2.229×10⁻³. The error at the end is 5.18×10⁻⁴. It is not an exact invariant.
- Feedback, same oscillation. At t = 0.5 the mean separation from the frozen-field twin is 1.63×10⁻⁵. At t = π it is 0.0186. The self-consistent mode is −0.009981. The twin’s own charge mode is −0.0385. Feedback is what returns the wave.
- Two-stream dispersion. At k v0 = √(3/8), γ = 0.3535533905932736 against ω_p/(2√2). The fast branch is 1.875 and the slow branch is −0.125. For k v0 = 2 the slow branch is positive and the growth is 0.
- Two-stream run, 128 cells, 32 particles per cell, Δt = 0.02, eigenmode amplitude 10⁻⁴. Mode amplitude at t = 0 is 9.996×10⁻⁵. Growth fitted from t = 6 to 16 is 0.35668, 0.88% above ω_p/(2√2). Gauss residual stayed under 3×10⁻¹³. Neutrality under 10⁻¹⁶. Relative energy error at t = 28 is 5.01×10⁻⁴. The later amplitude, 0.160, is past the linear window and is not compared with a saturation law.

Stability used here: ω_p Δt = 0.05, and the leapfrog limit is 2. A coarse grid lowers the cold frequency before it changes the sign of the error. The live frame still caps the clock at about 0.033 s, so the PIC step of 0.05 does not dump a stalled tab into one giant step.

Not in this release: ion motion, a magnetic field, collisions, a relativistic push, and any coupling of this charge density into the vacuum wave.

## 1.4.0 — prescribed plane wave and a Boris charge layer

The swarm, the tracer pair, and the string are unchanged. Charges are a fifth Laboratory layer. They sample a vacuum wave. They do not source it, and they do not push the other layers.

Normalization: c = 1, ω = 1, m = 1, q = +1 in the view, E0 = 0.02 so a0 = |q| E0 / (m ω c) = 0.02. The wave is E = E0 cos(kx − ωt) ŷ and B = (E0/c) cos(kx − ωt) ẑ, with k = ω/c. The push is the nonrelativistic Boris leapfrog. Velocity sits on the half-step. The start is v(−Δt/2) = v(0) − a(0) Δt/2. The live step is 1/32, at most 4 steps a frame. The copper curve is Ey/E0. Particle y and the velocity ticks are magnified for the view. That gain is not a change of units.

The magnetic field does no work. The recorded electric work of a step is q ((v_before + v_after)/2) · E Δt, with E frozen at the start of the step. The residual is |K − K0 − W|.

Executed `node --experimental-strip-types --test` on the five field files: 29 passed, 0 failed. The new file is `src/field/plane-wave.test.ts`. The older checks still pass, including the backlog check.

Measured:

- Vacuum sample. Bz = Ey/c. A one-sided Faraday residual stays under 10⁻⁶. A centered Ampere residual, c = 1 and no current, stays under 10⁻⁵.
- Uniform B = 1, v⊥ = 0.1, one gyroperiod. Position error at 32, 64, 128, 256 steps: 2.017×10⁻³, 5.045×10⁻⁴, 1.262×10⁻⁴, 3.154×10⁻⁵. Order 1.9997. Largest |ΔK| on a step 1.73×10⁻¹⁸.
- Uniform E = 0.2, T = 1, Δt = 1/64. x = 0.09999999999999985 against ½ a T² = 0.1. Leapfrog work equals ΔK at 0.0196875. The synchronized kinetic energy ½ m (a T)² equals q E x at 0.020000.
- Crossed fields, E = 0.05 x̂, B = 1 ẑ, q = −2, m = 3, T = 2. Drift is (0, −E/B). y = −0.09999999999999924 against −0.1. Work 8.67×10⁻¹⁹ and ΔK = 0. Position error stays under 10⁻¹⁵ at every tried step. It does not tighten further. It is already roundoff.
- Weak wave, a0 = 0.02, one period. |vy − (E0/ω) sin(ωt)| at the half-step: 1.251×10⁻⁵, 1.255×10⁻⁵, 1.257×10⁻⁵, 1.257×10⁻⁵ for 64, 128, 256, 512 steps. It does not fall with Δt. Halving a0 to 0.01 cuts that gap to 1.570×10⁻⁶. Energy residual stays near 10⁻¹⁹. The gap is the magnetic correction, not a timestep error.
- Same wave against a Boris run at Δt = 1/1024, T = 1, same second-order start. Position error at 64, 128, 256 steps: 1.868×10⁻⁷, 4.615×10⁻⁸, 1.099×10⁻⁸. Order 2.017.

Clock backlog is the largest accumulator that still holds at least one unspent step after the frame cap (pair 4, string 6, charges 4). A push of 10/128 with a cap of 4 leaves time at 4/128 and the accumulator at 6/128. Laboratory prints that remainder. It is not discarded. A frame that stays over the cap is not caught up.

Not in this release: gravity, radiation reaction, a relativistic push, and any current or charge density back into Maxwell’s equations.

## 1.3.0 — fixed pair clock and a separate wave

The swarm still follows the frame. The tracer pair does not.

- Pair step is 1/128. A frame only fills an accumulator. At most 4 steps are taken per frame.
- Pause adds no time. Single-step takes one step of 1/128 and does not spend the accumulator.
- Separation is the minimum image on the periodic box.
- Laboratory shows mean separation, maximum separation, relaxation alignment, slip |v−u|, and a separation trace.
- λ can be changed. The swarm rate is unchanged.
- Wave layer is a 1D periodic string. It does not enter the particle step.

Checks, including the previous field tests: the new files passed with the old ones. Counts below are from `src/field/timing.test.ts` and `src/field/wave.test.ts`.

- Schedules 8×(1/128), 4×(2/128) and 1×(8/128), seed 214, 6 flux points: ideal and relaxation states match.
- A half-step stays in the accumulator. One manual step then leaves time at 1/128 and the accumulator untouched.
- Minimum image across the flux period: 0.04, not the long arc.
- Series at T = 0.5, seed 214, 8 points, Δt = 1/128: mean separation 0.286, max 0.680, ideal alignment 1, relaxation alignment 0.774, slip 0.648.
- Hyperbolic flow u = (y, x), Heun against the closed form at T = 0.5. Errors 8.204×10⁻⁶, 2.042×10⁻⁶, 5.095×10⁻⁷, 1.273×10⁻⁷. Order 2.003.
- Same flow, Δt = 0.001, T = 0.4. Gap from the passive tracer at λ = 1, 2, 4, 8, 16, 32: 0.0222, 0.0194, 0.0152, 0.0102, 0.00587, 0.00310. At λ = 400 the split sits 2.10×10⁻⁴ from forward Euler, which is the infinite-λ limit of this scheme.
- Standing wave, two traveling waves. Identity holds to 10⁻¹². Verlet L2 at T ≈ 1: N = 32, 64, 128 gives 8.69×10⁻⁴, 2.26×10⁻⁴, 5.55×10⁻⁵. Order 1.94.
- Driven oscillator, ζ = 0.05, ω0 = 1, after t = 140. Peak is at ω = 1. Amplitude 9.993 against the steady value 10.

A frame longer than 4/128 is truncated, so a stalled tab is not the same integral as real time.

## 1.2.0 — passive tracer against relaxation

The baseline swarm is unchanged. Laboratory can show a second pair on flux and shear only.

Same seed, same periodic box, same clock, same prescribed velocity. The only change is the rule.

- Passive: dx/dt = u, Heun step. Rings.
- Relaxation: dv/dt = λ(u − v), dx/dt = v, with the canvas split. Dots. λ = 3.3 flux, 2.5 shear.
- v(0) = u(x0). No pointer. No speed cap.
- Layers: Swarm, Ideal, Relax. Seed resets both the pair and the clock.

Executed `node --experimental-strip-types --test src/field/flows.test.ts src/field/compare.test.ts`: 14 passed, 0 failed.

Measured:

- Uniform u = (1, 0), v(0) = u, T = 1, Δt = 0.05: separation < 10⁻¹². Both alignments = 1.
- Uniform, relaxation from rest, λ = 3.3, against the exact integral. Position error at T = 1: 2.342×10⁻², 1.187×10⁻², 5.978×10⁻³, 2.999×10⁻³ for Δt = 0.05, 0.025, 0.0125, 0.00625. Order 0.980.
- Passive rotation, one turn, Heun against the circle. Error 2.586×10⁻², 6.460×10⁻³, 1.615×10⁻³, 4.037×10⁻⁴ at 40, 80, 160, 320 steps. Order 2.000.
- Flux pair, seed 214, 12 points, Δt = 0.01, T = 1.5, period 1.6. Mean separation 0.585, max 0.999. Ideal alignment 1. Relaxation alignment 0.843. Repeat run identical.
- Flux self-convergence to Δt = 0.001, one particle, T = 0.5. Ideal errors 6.492×10⁻³, 1.301×10⁻³, 2.857×10⁻⁴ (orders 2.32 then 2.19). Relaxation errors 3.309×10⁻³, 8.240×10⁻⁴, 2.049×10⁻⁴ (orders 2.01 then 2.01). This is the same scheme against a finer copy of itself, not an analytical orbit.
- Shear pair, seed 214, 8 points, Δt = 0.02, T = 1. Mean separation 0.309, max 0.475. Ideal alignment 1. Relaxation alignment 0.764.
- Flux stencil, probe 10⁻⁶. |∇·v| max: ε = 10⁻² → 4.987×10⁻³; ε = 2×10⁻³ (the canvas) → 1.996×10⁻⁴; ε = 10⁻³ → 4.989×10⁻⁵; ε = 10⁻⁴ → 4.948×10⁻⁷. The canvas stencil was not changed.

## 1.1.0 — audit baseline

The first canvas stays. GitHub baseline `2ff1915` is the integrator this release started from. Particle motion was not replaced.

Added:

- Explore, Laboratory, and Atlas as the three modes.
- A register in `src/field/register.ts`. Classes are not promoted.
- `lorentzPush` and `memoryStep` pulled out of the canvas so the same formulas can be tested.
- Pause and single-step in Laboratory. The step is still the baseline step.
- Field checks in `src/field/flows.test.ts`.

Executed `node --experimental-strip-types --test src/field/flows.test.ts`: 7 passed, 0 failed.

Measured residuals, same grid as the tests:

- flux \|∇·v\| max = 2.355×10⁻⁴
- shear \|∇·v\| max = 1.166×10⁻¹¹
- Lorentz \|∇×E\| max = 6.366×10⁻¹²
- magnetic rotation, E = 0: speed error < 10⁻¹²
- electric kick, ω = 0: error against E Δt < 10⁻¹²
- memory z matches e^{−Δt/τ} with v frozen, error < 10⁻¹²
- zero state stays zero

Not done: gravity, waves, plasma, scale transitions, comparison mode, seeds, three-dimensional view. Those wait on a separate verified module.
