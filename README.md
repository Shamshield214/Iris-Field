# Iris Field

Iris — mapping the connective mechanisms of nature across scales through established science and mathematics.

Interactive 2D particle field. The first canvas is preserved. It illustrates four kinematic models. It is not a certified MHD, plasma, or gravitational solver.

Live deployment: [iris-field.vercel.app](https://iris-field.vercel.app/)

## Modes

- **Explore.** The field, the active equation, and the pointer. Drag to stir.
- **Laboratory.** Particle count, force, trails, color, links, pointer, background, pause, and single-step. Layers for the swarm, the ideal tracer, the relaxation twin, the string, the charge sample, and the electrostatic PIC. Readouts for the swarm are screen units. The charge readout is the normalized Boris state. The PIC readout is the normalized Vlasov–Poisson state.
- **Atlas.** Each visible feature is classed ESTABLISHED, DERIVED, SIMULATED, HYPOTHETICAL, or ARTISTIC, with the equation, units, assumptions, and what is not claimed.

Only one of the four canvas fields runs at a time. The string and the charge sample have their own clocks. They are not coupled to that field or to each other.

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
| Vacuum plane wave | ESTABLISHED, prescribed | `src/field/plane-wave.test.ts` |
| Boris charge push | SIMULATED, nonrelativistic | same |
| Electrostatic PIC | SIMULATED, CIC and leapfrog | `src/field/pic.test.ts` |

Measured on this baseline, 9×9 samples at t = 0, 1.7, 4.2: flux \|∇·v\| max 2.4×10⁻⁴ (the ψ stencil), shear \|∇·v\| max 1.2×10⁻¹¹, Lorentz \|∇×E\| max 6.4×10⁻¹².

Scientific reference: Project Michael research package 1.4, Iris Scientific Atlas. Iris is a name, not a force.

## Comparison

The pair now steps at a fixed 1/128. Rendering only fills an accumulator, so the same seed finishes in the same place under different frame rates, up to four steps per frame. Separation is the short periodic distance. Slip is |v − u|. Raising λ pulls the dots toward the rings, and then toward the Euler limit of this split rather than toward Heun. The Wave layer is a separate string: interference of two traveling waves, plus a resonance check that is not drawn on the particles. It does not push them.

## Charges

Laboratory can show a prescribed vacuum plane wave and five charges. c = 1, ω = 1, E0 = 0.02, so a0 = 0.02. E and B satisfy the vacuum relations. The integrator is Boris, nonrelativistic, with velocity on the half-step. Kinetic-energy change is compared with electric work. The magnetic field does no work. The particles do not alter E or B. This is not the screen Lorentz illustration, and it is not a plasma.

The checks are in `src/field/plane-wave.test.ts`. Gyro-orbit error is second order and speed is kept. Uniform E is the leapfrog parabola. E×B drift does not depend on q or m and is already at roundoff for a particle that starts on the drift. The quiver formula is the weak-field limit: the leftover against the full push shrinks when a0 shrinks, not when Δt shrinks.

## Electrostatic PIC

Laboratory can show a periodic 1D electrostatic plasma: mobile electrons and a fixed neutralizing ion background. It is not the vacuum wave and not a Maxwell solver. Deposit and gather use cloud-in-cell. Poisson uses the three-point Laplacian. Particles use leapfrog. Dots feel the updated field. Rings keep the field from t = 0.

Normalization is e = m = ε0 = n0 = 1, so the plasma frequency is 1. The cold equilibrium stays field-free. A small cold displacement oscillates at that frequency once the grid is fine; the grid error is second order, and the leapfrog shift is the separate time error. Random loading noise falls with particle number. Over a long run the relative energy error of the linear oscillation stays small and is not claimed to be zero. The two-stream check uses the cold equal-beam dispersion. Its fastest growth is ωp / (2√2).

## Known limits

Screen units for the swarm, not SI. Two dimensions for the swarm; the PIC layer is one dimension. The comparison box is the period of the prescribed velocity, not the pixel screen. The charge layer uses c = 1 and stays at a0 = 0.02. Its vertical gain is a view, as is the PIC phase-space gain. No gravity. No plasma feedback in the vacuum wave. The PIC ions do not move, and the PIC field is electrostatic only. No relativistic push. The string, the plane wave, and the PIC layer are not coupled to each other or to the swarm. A frame that exceeds the step cap keeps the unused time as backlog and shows it. That time is not thrown away, and a sustained overrun is not caught up. Pause does not make the integration symplectic. Circulation on screen is not a line integral and not helicity. The momentum-conserving PIC scheme does not conserve energy exactly, and a coarse grid moves the cold frequency.
