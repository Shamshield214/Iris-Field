# Benchmark manifest

Numbers below are the console logs of the tests named here. A tolerance is the assertion in the test file. A smaller logged error is not a tighter guarantee than that assertion. Do not replace a logged value with a round number and then treat the round number as the measurement.

Command:

```bash
node --experimental-strip-types --test src/field/em-pic.test.ts src/field/em-pic-2d.test.ts
```

`npm test` runs those files together with the earlier field checks. The electrostatic PIC, the prescribed wave, the string, and the swarm comparisons are separate files and are not modified by this manifest.

## Normalization

Shared by the electrostatic PIC and both electromagnetic PIC modules:

- e = m_e = ε0 = n0 = 1, so ω_p = 1
- electron q/m = −1
- fixed ions, n_i = 1, so ρ = 1 − n_e
- macroparticle mass = L/N in one dimension and (Lx Ly)/N in two dimensions
- macroparticle charge = −mass
- time is in ω_p⁻¹

Electromagnetic modules also set c = 1, so μ0 = 1 and the skin depth is 1.

## 1D3V electromagnetic PIC

Solver: `src/field/em-pic.ts`. Tests: `src/field/em-pic.test.ts`.

Yee layout. Nodes hold Ey, Ez, Jy, Jz, ρ. Faces hold Ex, Jx, By, Bz. Bx is identically 0. Faraday is split around Boris. Jx is the one-dimensional Esirkepov deposit. The wall sets Ey(0) = A cos(ω t) and Ey(L) = 0 after the update. Ampere does not update those boundary nodes.

### Particle shape

Linear CIC, principal zone: S(k) = [sin(ξ)/ξ]² with ξ = k Δx/2. The cold transverse root used here is

Ω² = κ² + ω_p² S(k)², κ = sin(ξ)/(Δx/2), ω = (2/Δt) arcsin(Ω Δt/2).

The first alias is weighted by [ξ/(ξ+π)]⁴ relative to the principal zone. It is not inside that root.

Test: "the CIC shape, not a finer time step, closes the cold-frequency gap".

| Quantity | Value |
|---|---|
| Grid, Δt, particles per cell, k | 64, 0.01, 16, 1 |
| Measured ω | 1.413372599 |
| Shape root | 1.413373659 |
| Shape gap | 1.061×10⁻⁶ |
| Yee-fluid root, S = 1 | 1.413941433 |
| Fluid gap | 5.688×10⁻⁴ |
| S(k) | 0.999197 |
| Alias weight | 5.602×10⁻⁸ |

Assertion: alias weight < 10⁻⁵, shape gap < 1/4 of the fluid gap, and shape gap < 2×10⁻⁴.

### Staggered energy

Half-step kinetic energy changes by the electric work. The magnetic field does no work. Integer-time kinetic energy pushes the half-step velocity by Δt/2. Integer-time field energy Faraday-advances a copy of B by Δt/2. Their sum is a diagnostic. On the uniform beam it drifts by a relative 1.00×10⁻⁴ over T = 20. That number is from the 1.6.0 beam check and is not restated as a new invariant.

### Driven-wall ledger

After both halves of Faraday, B is at the half-step and the boundary E is still the value Faraday used. S_x = Ey Bz − Ez By at that pair. The ledger adds S_x(0) Δt to the injected energy and S_x(L) Δt to the outgoing energy. Node energy uses a half-cell at each wall. The closed residual is

account = (K + W) − (K + W)_0 − injected + outgoing.

`energyError` is still |Δ(K+W)| / |(K+W)_0|. On a driven wall that ratio is large because the initial energy is the small stored field. It is not the closed residual.

Test: "driven-wall energy changes by the injected Poynting flux". 400 steps, Δt = 0.02, A = 0.01, L = 4, Δx = 0.05.

| Run | ΔU | Injected | Outgoing | Largest \|account\| | Final account | U0 |
|---|---|---|---|---|---|---|
| Prepared skin, ω = 0.5, 4 per cell | 9.947×10⁻⁵ | 1.002×10⁻⁴ | 0 | 2.587×10⁻⁶ | −7.46×10⁻⁷ | 2.855×10⁻⁵ |
| Drive from rest, ω = 0.5, no particles | 4.427×10⁻⁴ | 4.438×10⁻⁴ | 0 | 1.806×10⁻⁶ | −1.022×10⁻⁶ | 1.350×10⁻⁶ |
| Drive from rest, ω = 2, no particles | 3.977×10⁻⁴ | 3.981×10⁻⁴ | 0 | 2.138×10⁻⁶ | −4.02×10⁻⁷ | 1.350×10⁻⁶ |

Assertion: |outgoing| < 10⁻¹⁵, largest |account| < 5×10⁻⁶, and |ΔU| > 20 times that residual. The tolerance is unchanged from the full-cell draft. The residual is still a few 10⁻⁶, not roundoff.

Before that half-cell weighting, the same protocol logged:

| Run | ΔU | Injected | Largest \|account\| |
|---|---|---|---|
| Prepared skin | 9.899×10⁻⁵ | 9.646×10⁻⁵ | 2.952×10⁻⁶ |
| Drive from rest, ω = 0.5 | 4.420×10⁻⁴ | 4.435×10⁻⁴ | 2.546×10⁻⁶ |
| Drive from rest, ω = 2 | 3.976×10⁻⁴ | 3.974×10⁻⁴ | 2.539×10⁻⁶ |

### First cell, half-cell charge, Nyquist, and the drawn energy

Test: "a linear field is exact in the first wall cell, including past the first face". Δx = 0.2. Worst |Ey| error 0. Worst |Bz| error 7.105×10⁻¹⁵. Worst |Ex| error 2.220×10⁻¹⁶. Assertion: each under 10⁻¹².

Test: "a quiet wall plasma is neutral in the half-cells and satisfies boundary Gauss". ∫ρ dx = 5.274×10⁻¹⁷. Boundary |ρ| and the Gauss residual are 3.553×10⁻¹⁵. Continuity over 40 steps is 0. Assertion: charge under 10⁻¹² at the start, Gauss and continuity under 10⁻⁸ after the run.

Test: "the CFL bound is the difference between a steady Nyquist mode and a growing one". Production `emCflAllows` is true only for c Δt/Δx ≤ 0.95. It was previously true through 1. The Nyquist eigenmode peak ratio is 1 at 0.95 and at 1, 400 steps. A B = 0 checkerboard ratio is 1 at CFL 0.5 after 80 steps, 161 at CFL 1 after 80 steps, and 5.897×10²¹ at CFL 1.2 after 40 steps. Assertion: eigenmode ratios within 10⁻³ of 1, raw edge above 10, CFL 1.2 above 2.

The electrostatic energy at the live amplitude is in `src/field/pic.test.ts`, not in this electromagnetic file. Over T = 100 the worst |ΔU|/U0 is 2.229×10⁻³ at α = 0.01, 0.16985 at α = 0.05 with 16 per cell, and 0.17763 in the live 12-per-cell load. Gauss stays near 10⁻¹⁴. The two-stream late growth is 0.353371 against 0.353553. Before the Doppler term the same window was 0.35668. The early window is now 0.353725.

The 1.6.0 measurements that this file does not overwrite remain in that changelog entry. The corrected ledger, the Nyquist split, the half-cell charge, and the finite-amplitude electrostatic energy are recorded in changelog 1.7.1.


## 2D3V electromagnetic PIC

Solver: `src/field/em-pic-2d.ts`. Tests: `src/field/em-pic-2d.test.ts`. This file does not call the 1D solver.

Locations: Ex and By at (i+½, j); Ey and Bx at (i, j+½); Ez, ρ, and Jz at (i, j); Bz at (i+½, j+½). Jx sits with Ex. Jy sits with Ey.

Faraday: ∂Bx/∂t = −∂Ez/∂y, ∂By/∂t = ∂Ez/∂x, ∂Bz/∂t = ∂Ex/∂y − ∂Ey/∂x.

Ampere: ∂Ex/∂t = ∂Bz/∂y − Jx, ∂Ey/∂t = −∂Bz/∂x − Jy, ∂Ez/∂t = ∂By/∂x − ∂Bx/∂y − Jz.

CFL: c Δt √(1/Δx² + 1/Δy²) ≤ 1. `yee2Frequency` returns NaN only when Ω Δt/2 > 1. The test uses kx = ky = π/Δx and Δt = 0.8 Δx for that NaN, and an axial Nyquist mode at Δt = 0.4 Δx for a finite value.

Vacuum frequency: Ω = √(κx² + κy²), then the leapfrog arcsin. The oblique eigenvector is Ex = −(κy/Ω) A, Ey = (κx/Ω) A, Bz = A, with Bz advanced by ω Δt/2. A negative amplitude starts at phase π, so phase tests subtract the initial phase.

Discrete div B, evaluated at the Bz point: (Bx[i+1,j] − Bx[i,j])/Δx + (By[i,j+1] − By[i,j])/Δy. It is initialized from a node vector potential and preserved by Faraday.

Gauss at nodes: (Ex[i] − Ex[i−1])/Δx + (Ey[j] − Ey[j−1])/Δy = ρ. Charge-conserving current preserves it. It does not create it. A random load with E = 0 keeps a Gauss residual equal to ρ.

### Logged checks

| Check | Logged result | Assertion |
|---|---|---|
| Moving random plasma, one step | continuity 9.21×10⁻¹⁵, div B = 0, Gauss 0.802 | continuity < 10⁻⁹ |
| Vector-potential B, 40 steps | div B from 1.39×10⁻¹⁷ to 1.02×10⁻¹⁶; Gauss 1.23 | initial < 10⁻¹², later < 10⁻⁹ |
| Vacuum 32², Δt = 0.02, axial x | ω = 0.998411, phase gap 4.62×10⁻¹⁴, Gauss 0, div B 0 | phase < 10⁻⁶ |
| Axial y | same gap and ω | same |
| Oblique (1, 1) | ω = 1.411990, phase gap 8.88×10⁻¹⁵, Gauss 3.19×10⁻¹⁶, div B 0 | same |
| Continuum phase, n = 16, 32, 64 | 4.727×10⁻³, 1.183×10⁻³, 3.049×10⁻⁴, order 1.999 | order > 1.5 and the finest error < 0.1 of the coarsest |
| Anisotropy, \|k\| = 10, 48², T = 0.4 | (10, 0): Yee ω = 9.314653, Yee angle 6.22×10⁻¹⁵, continuum angle 0.27414. (6, 8): Yee ω = 9.635093, Yee angle 1.78×10⁻¹⁵, continuum angle 0.14596 | each Yee angle < 10⁻⁴, each continuum angle > 0.05, and the two continuum angles differ by > 0.02 |
| Cold transverse wave, 32×4, Δt = 0.02, A = 10⁻⁴ | ω = 1.410574, shape root 1.410857, fluid root 1.413126, Gauss 4.14×10⁻¹⁵, continuity 3.44×10⁻¹⁴ | shape gap smaller than the fluid gap and under 2×10⁻³; Gauss and continuity under 10⁻⁸ |
| Gyro, deposit off, ω = 0.8, v = 0.04 | errors 8.37×10⁻⁴, 2.09×10⁻⁴, 5.23×10⁻⁵ at Δt = 0.05, 0.025, 0.0125; order 1.9997 | finest error < 0.3 of the coarsest, order > 1.5 |
| Langmuir, 32×4, Δt = 0.025, α = 0.01, T = 12 | Gauss 4.90×10⁻¹⁶, continuity 2.54×10⁻¹⁴, work gap 1.61×10⁻¹⁶, field peak 9.870×10⁻⁴, kinetic peak 9.863×10⁻⁴, relative energy 2.65×10⁻⁴, div B 0 | energy error < 0.05 |
| ppc noise, 16×16, four seeds | rms ρ 0.33699 at 4 per cell, 0.16769 at 16, ratio 2.010 | ratio between 1.6 and 2.4 |

Uniform gyration is a test-particle gather and Boris push. Deposit is off. A net electron current has no periodic magnetic equilibrium, because the curl of a periodic B has zero mean.

## Filamentation

Cold symmetric beams, density 1/2 each, vz = ±v0, wave vector along x. The unstable pair is By and Ez. From the cold Maxwell fluid:

ω⁴ − (ω_p² + c² k²) ω² − ω_p² k² v0² = 0

γ² = [ √((ω_p² + c² k²)² + 4 ω_p² k² v0²) − (ω_p² + c² k²) ] / 2

Small-v0 limit: γ = |k| v0 / √(ω_p² + c² k²).

| v0 | Full γ | Limit |
|---|---|---|
| 0.05 | 0.035344 | 0.035355 |
| 0.15 | 0.105771 | — |
| 0.20 | 0.140726 | 0.141421 |

Sources for the root: derived in `em-pic-2d.ts` from the cold Maxwell fluid. The nonrelativistic symmetric-beam limit is consistent with Akhiezer et al., Plasma Electrodynamics (1975), and the cold-fluid reduction in Bret, Gremillet, and Dieckmann, Phys. Plasmas 17, 120501 (2010). The grid is Yee (1966), the push is Boris (1970), and the current is Esirkepov, Comput. Phys. Commun. 135, 144 (2001). Birdsall and Langdon, chapter 15, is the PIC reference.

The eigenmode seed also excites the oscillating root near √(ω_p² + c² k²) ≈ 1.42. Early |By| is not a pure exponential. The fit uses the absolute value of the signed By cosine from t = 32 to 46. It does not use a rectified hypot amplitude on a short early window.

Test: "filamentation grows at the cold-beam rate, and a quiet beam does not". ny = 4, 4 particles per cell, Δt = 0.04, T = 48, k = 1, v0 = 0.15 unless noted.

| Run | γ | Final \|By\| | Gauss | Continuity | div B | Particles | Time |
|---|---|---|---|---|---|---|---|
| 16 cells, seed 10⁻⁵ | 0.106665 | 7.85×10⁻⁴ | 5.8×10⁻¹⁶ | 1.5×10⁻¹⁴ | 0 | 256 | 0.219 s |
| 32 cells, seed 10⁻⁵ | 0.107309 | 8.04×10⁻⁴ | 3.6×10⁻¹⁵ | 1.5×10⁻¹⁴ | 0 | 512 | 0.313 s |
| 48 cells, seed 10⁻⁵ | 0.107404 | 8.08×10⁻⁴ | 7.3×10⁻¹⁵ | 1.5×10⁻¹⁴ | 0 | 768 | 0.474 s |
| 32 cells, seed 10⁻⁴ | 0.107191 | 8.04×10⁻³ | 3.6×10⁻¹⁵ | 1.9×10⁻¹⁴ | 0 | 512 | 0.312 s |
| 32 cells, v0 = 0, seed 10⁻⁵ | −5.30×10⁻⁴ | peak 1.002×10⁻⁵ | 3.6×10⁻¹⁵ | 2.2×10⁻¹⁴ | 0 | 512 | 0.313 s |
| 32 cells, no magnetic seed, jitter 0.001 | 0.1040 | 6.84×10⁻⁵ | 1.71×10⁻³ | 1.63×10⁻¹⁴ | ~0 | 512 | 0.311 s |

Rates on the four seeded unstable runs are each within 2% of 0.105771. The 16-cell rate is closer than the 48-cell rate. No spatial order is claimed. The two seeds on 32 cells differ by 1.2×10⁻⁴. The quiet peak stays under twice the seed. The seeded final amplitude is more than 20 times the seed. Throughput in this runtime is 1.41×10⁶ particle-steps/s at 256 particles and 1.96×10⁶ at 512.

A separate run of the same 32-cell filament, jitter 0.015, no magnetic seed, 1200 steps: final |By| = 1.688×10⁻³, Gauss residual 0.0256, continuity 1.95×10⁻¹⁴, div B 2.8×10⁻¹⁶, elapsed 0.414 s. That magnetic noise exceeds the grown 10⁻⁵ coherent seed. The 10⁻⁵ check is not below every loading error. It is below the 0.001 jitter used in the locked test, and it is not below 0.015.

The live Laboratory filament uses seed 0.02 on a 32×16 grid so the stripe can be seen. That amplitude is not the 10⁻⁵ measurement, and the live run leaves the linear window. The color scale is the maximum in the frame.

## Limitations

- Nonrelativistic Boris push. v0 = 0.15 is inside that model. This is not a relativistic Weibel filament.
- Two dimensions. No claim about three-dimensional magnetic topology.
- Fixed ions. No collisions, no gravity, no radiation reaction.
- Integer-time field energy is a diagnostic. The 1D wall account is closed to a few 10⁻⁶, not to roundoff.
- Random loads are not projected onto Gauss’s law. Their Gauss residual is the charge error, and it is preserved.
- The filament seed is impure. An early growth fit is the wrong comparison.
- Layers are not coupled. The 2D module does not replace the 1D module.
- Rendering does not add a force, a vortex, or a filament. It maps By or Bz, Jz, and the particle velocity component that the case actually stores.
