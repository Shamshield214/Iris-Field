# Iris Field

Iris — mapping the connective mechanisms of nature across scales through established science and mathematics.

Interactive 2D particle field. The first canvas is preserved. It illustrates four kinematic models. It is not a certified MHD, plasma, or gravitational solver.

Live deployment: [iris-field.vercel.app](https://iris-field.vercel.app/)

## Modes

- **Explore.** The field, the active equation, and the pointer. Drag to stir.
- **Laboratory.** Particle count, force, trails, color, links, pointer, background, pause, and single-step. Readouts are screen units.
- **Atlas.** Each visible feature is classed ESTABLISHED, DERIVED, SIMULATED, HYPOTHETICAL, or ARTISTIC, with the equation, units, assumptions, and what is not claimed.

Only one field runs at a time. They are not coupled.

## Run

```bash
npm install
npm run dev
```

Open the printed local URL. `npm test` includes the field checks. `npm run build` makes the Vercel build.

## What is actually calculated

| Piece | Class | Check |
|---|---|---|
| Flux and shear velocities | DERIVED, divergence-free | `src/field/flows.test.ts` |
| Lorentz electric field | DERIVED, curl-free in the plane | same |
| Magnetic rotation | SIMULATED, speed kept when E = 0 | same |
| Memory kernel | DERIVED linear exponential, v frozen on the step | same |
| Trails, links, color, pointer | ARTISTIC | not in the integrator |

Measured on this baseline, 9×9 samples at t = 0, 1.7, 4.2: flux \|∇·v\| max 2.4×10⁻⁴ (the ψ stencil), shear \|∇·v\| max 1.2×10⁻¹¹, Lorentz \|∇×E\| max 6.4×10⁻¹².

Scientific reference: Project Michael research package 1.4, Iris Scientific Atlas. Iris is a name, not a force.

## Comparison

Laboratory can show two extra populations on Flux and Shear. Rings are passive tracers, `dx/dt = u`. Dots use the baseline relaxation, `dv/dt = λ(u − v)`. They share a seed, a periodic box, and the clock. The pointer is not part of that pair. Lorentz and memory leave the pair off. Numbers from the fixed-step checks are in `CHANGELOG.md`. The live separation uses the frame step.

## Known limits

Screen units for the swarm, not SI. Two dimensions. The comparison box is the period of the prescribed velocity, not the pixel screen. No gravity, waves, or plasma. Pause does not make the integration symplectic. Circulation on screen is not a line integral and not helicity.
