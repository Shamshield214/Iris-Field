# Changelog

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
