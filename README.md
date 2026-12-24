# Iris Field

Iris — mapping the connective mechanisms of nature across scales through established science and mathematics.

Interactive 2D particle field. The first canvas is preserved. It illustrates four kinematic models. It is not a certified MHD, plasma, or gravitational solver.

Live deployment: [iris-field.vercel.app](https://iris-field.vercel.app/)

## Modes

- **Explore.** The field, the active equation, and the pointer. Drag to stir.
- **Laboratory.** Particle count, force, trails, color, links, pointer, background, pause, and single-step. Layers for the swarm, the ideal tracer, the relaxation twin, the string, the charge sample, the electrostatic PIC, and the electromagnetic PIC. Readouts for the swarm are screen units. The charge readout is the normalized Boris state. The PIC readout is the normalized Vlasov–Poisson state. The EM readout is the normalized 1D3V Maxwell state.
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
| Electromagnetic PIC | SIMULATED, Yee, Boris, Esirkepov | `src/field/em-pic.test.ts` |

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

## Electromagnetic PIC

Laboratory can show a separate 1D3V plasma. The electrons have three velocity components. The fields vary only with x. Normalization adds c = 1, so μ0 = 1 and the skin depth is 1. The grid is Yee’s. The push is Boris. The longitudinal current is charge-conserving. The electrostatic PIC module is not modified and is not called by this one.

A periodic vacuum mode stays on the Yee phase. Against c k the phase error is second order in the spacing. The CFL bound c Δt/Δx = 1 is sharp: below it a Nyquist mode holds its amplitude, and above it the mode grows. A cold transverse wave approaches ω² = ω_p² + c² k² as the grid is refined. The remaining gap to the Yee-fluid root is the CIC shape, and it does not fall when only Δt is reduced. Below cutoff a driven wall settles to the evanescent profile; above cutoff the same wall launches a propagating wave. That wall replaces Ey, so its |ΔU| is not a closed energy account. Gauss’s law and charge continuity stay at roundoff. Magnetic rotation does no work. The periodic vacuum Poynting flux matches the field energy density.

## Known limits

Screen units for the swarm, not SI. Two dimensions for the swarm. The electrostatic and electromagnetic layers are each one spatial dimension. The comparison box is the period of the prescribed velocity, not the pixel screen. The charge layer uses c = 1 and stays at a0 = 0.02. Its vertical gain is a view, as are the PIC and EM gains. No gravity. No plasma feedback in the prescribed vacuum wave. The electromagnetic layer is the one that lets particles source E and B, and only along x. Ions do not move. No relativistic push. Bx is zero, so this grid has no magnetic monopole to measure and no reconnection, turbulence, jet, or spiral. The string, the plane wave, the electrostatic PIC, and the electromagnetic PIC are not coupled to each other or to the swarm. A frame that exceeds the step cap keeps the unused time as backlog and shows it. That time is not thrown away, and a sustained overrun is not caught up. Pause does not make the integration symplectic. Circulation on screen is not a line integral and not helicity. Neither PIC scheme makes K + field energy an exact invariant, and a coarse grid moves the cold frequency.
