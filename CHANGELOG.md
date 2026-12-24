# Changelog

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
